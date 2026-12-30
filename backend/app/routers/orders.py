"""Selling and buying. Stock, status, invoice and log are saved together, or not at all."""

from datetime import date
from decimal import Decimal
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Response
from pydantic import Field

from app.activity import Db, product_change, show_money, write_log
from app.checks import EachPrice, Input, Quantity, day, text
from app.database import ChangeKey, already_saved, transaction
from app.dependencies import Account, LoggedIn, by
from app.problem import Problem
from app.snapshot import snapshot
from app.stock import changing

router = APIRouter(prefix="/api")


class Line(Input):
    sku: str
    quantity: Quantity
    price: EachPrice


Lines = Annotated[list[Line], Field(max_length=200)]


class NewSalesOrder(Input):
    customer: Annotated[str, text("Enter a customer.")]
    ship_by: Annotated[date, day("Choose a ship by date.")]
    lines: Lines


class NewPurchaseOrder(Input):
    supplier: Annotated[str, text("Enter a supplier.")]
    expected: Annotated[date, day("Choose an expected date.")]
    lines: Lines


class SalesStep(Input):
    # What the person was looking at, so two clicks never move an order two steps.
    seen: str
    to: Literal["Packing", "Ready to ship", "Shipped", "Cancelled"]


class PurchaseStep(Input):
    seen: str
    to: Literal["Received", "Cancelled"]


NEXT = {"New": "Packing", "Packing": "Ready to ship", "Ready to ship": "Shipped"}

TODAY = "(select (now() at time zone timezone)::date from public.settings)"


def total_of(lines: list[tuple[int, Decimal]]) -> Decimal:
    return sum((quantity * price for quantity, price in lines), Decimal(0))


def check_lines(db: Db, lines: list[Line]) -> dict[str, int]:
    """The id of each product. Locked, so nobody archives or deletes one in the meantime."""
    if not lines:
        raise Problem(422, "Add at least one product.")
    skus = sorted({line.sku for line in lines})
    rows = db.execute("select id, sku, name, archived from public.products where sku = any(%s) order by id for update", (skus,)).fetchall()
    if len(rows) < len(skus):
        raise Problem(409, "A product on this order was deleted. Choose another one.")
    for row in rows:
        if row["archived"]:
            raise Problem(409, f"{row['name']} was archived. Choose another product.")
    return {row["sku"]: row["id"] for row in rows}


def party_id(db: Db, table: Literal["customers", "suppliers"], name: str, account: Account) -> dict[str, Any]:
    """The same name in other capitals is the same customer."""
    db.execute(
        f"insert into public.{table} (name, created_by) values (%s, %s) on conflict (lower(name)) do nothing", (name, account.id)
    )
    return db.execute(f"select id, name from public.{table} where lower(name) = lower(%s)", (name,)).fetchone()


def add_invoice(db: Db, account: Account, kind: Literal["customer", "supplier"], order: dict[str, Any], total: Decimal) -> str:
    counter, link = ("invoice", "sales_order_id") if kind == "customer" else ("bill", "purchase_order_id")
    return db.execute(
        f"""insert into public.invoices (number, kind, {link}, party_name, issued_on, due_on, total, created_by)
            select public.next_number(%s), %s, %s, %s, {TODAY}, {TODAY} + s.{kind}_terms_days, %s, %s from public.settings s returning number""",
        (counter, kind, order["id"], order["party"], total, account.id),
    ).fetchone()["number"]


def read_order(db: Db, query: str, number: str, seen: str) -> dict[str, Any]:
    order = db.execute(query, (number,)).fetchone()
    if not order:
        raise Problem(404, "This order can't be found.")
    if order["status"] != seen:
        raise Problem(409, f"Someone just changed this order. It is now {order['status']}.")
    return order


@router.post("/sales-orders")
def create_sales_order(new: NewSalesOrder, account: LoggedIn, key: ChangeKey = None) -> Response:
    with transaction() as db:
        if already_saved(db, key):
            return snapshot(db, account)
        ids = check_lines(db, new.lines)
        customer = party_id(db, "customers", new.customer, account)
        order = db.execute(
            f"""insert into public.sales_orders (number, customer_id, ordered_on, ship_by, created_by)
                values (public.next_number('sales_order'), %s, {TODAY}, %s, %s) returning id, number""",
            (customer["id"], new.ship_by, account.id),
        ).fetchone()
        for line in new.lines:
            db.execute(
                "insert into public.sales_order_items (sales_order_id, product_id, quantity, price) values (%s, %s, %s, %s)",
                (order["id"], ids[line.sku], line.quantity, line.price),
            )
        total = total_of([(line.quantity, line.price) for line in new.lines])
        write_log(db, by(account), "Sales", "created", f"{order['number']}, {customer['name']}", f"Order total: {show_money(total)}")
        return snapshot(db, account)


@router.put("/sales-orders/{number}/status")
def move_sales_order(number: str, step: SalesStep, account: LoggedIn) -> Response:
    """One step forward, or cancelled. Shipping takes out stock and makes the invoice."""
    with transaction() as db:
        order = read_order(
            db,
            """select o.id, o.status, c.name as party from public.sales_orders o join public.customers c on c.id = o.customer_id
               where o.number = %s for update of o""",
            number, step.seen,
        )
        if order["status"] not in NEXT or step.to not in (NEXT[order["status"]], "Cancelled"):
            raise Problem(409, "This order can't be changed that way.")
        record = f"{number}, {order['party']}"
        db.execute("update public.sales_orders set status = %s where id = %s", (step.to, order["id"]))
        if step.to != "Shipped":
            action = "cancelled" if step.to == "Cancelled" else "updated"
            write_log(db, by(account), "Sales", action, record, f"Status: {order['status']} → {step.to}")
            return snapshot(db, account)

        lines = db.execute(
            "select product_id, quantity, price from public.sales_order_items where sales_order_id = %s order by product_id, id", (order["id"],)
        ).fetchall()
        with changing(db, [line["product_id"] for line in lines]) as products:
            needs = {i: sum(line["quantity"] for line in lines if line["product_id"] == i) for i in products}
            short = [product["name"] for i, product in products.items() if needs[i] > product["stock"]]
            if short:
                raise Problem(409, f"Not enough stock: {', '.join(short)}.")
            for line in lines:
                db.execute(
                    "insert into public.stock_movements (product_id, type, change, sales_order_id, created_by) values (%s, 'Sold', %s, %s, %s)",
                    (line["product_id"], -line["quantity"], order["id"], account.id),
                )
        total = total_of([(line["quantity"], line["price"]) for line in lines])
        invoice = add_invoice(db, account, "customer", order, total)
        write_log(
            db, by(account), "Sales", "shipped", record, f"Invoice {invoice} created for {show_money(total)}",
            [product_change(products[line["product_id"]], "Sold", quantity=-line["quantity"], note=number) for line in lines],
        )
        return snapshot(db, account)


@router.post("/purchase-orders")
def create_purchase_order(new: NewPurchaseOrder, account: LoggedIn, key: ChangeKey = None) -> Response:
    with transaction() as db:
        if already_saved(db, key):
            return snapshot(db, account)
        ids = check_lines(db, new.lines)
        supplier = party_id(db, "suppliers", new.supplier, account)
        order = db.execute(
            f"""insert into public.purchase_orders (number, supplier_id, ordered_on, expected_on, created_by)
                values (public.next_number('purchase_order'), %s, {TODAY}, %s, %s) returning id, number""",
            (supplier["id"], new.expected, account.id),
        ).fetchone()
        for line in new.lines:
            db.execute(
                "insert into public.purchase_order_items (purchase_order_id, product_id, quantity, cost) values (%s, %s, %s, %s)",
                (order["id"], ids[line.sku], line.quantity, line.price),
            )
        total = total_of([(line.quantity, line.price) for line in new.lines])
        write_log(db, by(account), "Buying", "created", f"{order['number']}, {supplier['name']}", f"Order total: {show_money(total)}")
        return snapshot(db, account)


@router.put("/purchase-orders/{number}/status")
def move_purchase_order(number: str, step: PurchaseStep, account: LoggedIn) -> Response:
    """Receiving adds the stock and makes the bill to pay."""
    with transaction() as db:
        order = read_order(
            db,
            """select o.id, o.status, s.name as party from public.purchase_orders o join public.suppliers s on s.id = o.supplier_id
               where o.number = %s for update of o""",
            number, step.seen,
        )
        if order["status"] != "Ordered":
            raise Problem(409, "This order is already closed.")
        record = f"{number}, {order['party']}"
        db.execute("update public.purchase_orders set status = %s where id = %s", (step.to, order["id"]))
        if step.to == "Cancelled":
            write_log(db, by(account), "Buying", "cancelled", record, "Status: Ordered → Cancelled")
            return snapshot(db, account)

        lines = db.execute(
            "select product_id, quantity, cost from public.purchase_order_items where purchase_order_id = %s order by product_id, id",
            (order["id"],),
        ).fetchall()
        with changing(db, [line["product_id"] for line in lines]) as products:
            for line in lines:
                db.execute(
                    """insert into public.stock_movements (product_id, type, change, purchase_order_id, created_by)
                       values (%s, 'Received', %s, %s, %s)""",
                    (line["product_id"], line["quantity"], order["id"], account.id),
                )
        total = total_of([(line["quantity"], line["cost"]) for line in lines])
        bill = add_invoice(db, account, "supplier", order, total)
        write_log(
            db, by(account), "Buying", "received", record, f"Bill {bill} created for {show_money(total)}",
            [product_change(products[line["product_id"]], "Received", quantity=line["quantity"], note=number) for line in lines],
        )
        return snapshot(db, account)
