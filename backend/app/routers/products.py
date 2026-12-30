"""Products and stock."""

from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Response

from app.activity import Db, product_change, show_money, write_log
from app.checks import CostPrice, Input, SellingPrice, text, whole
from app.database import ChangeKey, already_saved, transaction
from app.dependencies import Admin, LoggedIn, by
from app.problem import Problem
from app.snapshot import snapshot
from app.stock import Products, changing

router = APIRouter(prefix="/api/products")

Name = Annotated[str, text("Enter a product name.")]
Category = Annotated[str, text(None)]
Unit = Annotated[str, text("Enter a unit, such as each or box.", 50)]
ReorderAt = Annotated[int, whole("Use a whole number, 0 or more.", 0)]


class NewProduct(Input):
    sku: Annotated[str, text("Enter a SKU, such as MUG-07.", 50)]
    name: Name
    category: Category = ""
    unit: Unit
    reorder_at: ReorderAt
    price: SellingPrice
    cost: CostPrice


class Details(Input):
    """Only what the person changed, so it doesn't undo what someone else changed."""

    name: Name | None = None
    category: Category | None = None
    unit: Unit | None = None
    reorder_at: ReorderAt | None = None


class NewPrices(Input):
    price: SellingPrice
    cost: CostPrice
    # The prices the person was looking at.
    old_price: Decimal
    old_cost: Decimal
    reason: Annotated[str, text("Enter a reason, such as supplier raised the cost.")]


class Correction(Input):
    change: Annotated[int, whole("Enter a whole number above 0.", -1_000_000_000)]
    reason: Annotated[str, text("Enter a reason, such as damaged or recounted.")]


class Archiving(Input):
    archived: bool


def found(products: Products, product_id: int) -> dict:
    if product_id not in products:
        raise Problem(404, "This product was deleted.")
    return products[product_id]


def open_orders(db: Db, product_id: int) -> list[str]:
    rows = db.execute(
        """select o.number from public.sales_orders o where o.status not in ('Shipped', 'Cancelled')
             and exists (select from public.sales_order_items i where i.sales_order_id = o.id and i.product_id = %(id)s)
           union all
           select o.number from public.purchase_orders o where o.status = 'Ordered'
             and exists (select from public.purchase_order_items i where i.purchase_order_id = o.id and i.product_id = %(id)s)""",
        {"id": product_id},
    ).fetchall()
    return [row["number"] for row in rows]


@router.post("")
def add_product(new: NewProduct, account: LoggedIn, key: ChangeKey = None) -> Response:
    with transaction() as db:
        if already_saved(db, key):
            return snapshot(db, account)
        product = db.execute(
            """insert into public.products (sku, name, category, unit, price, cost, reorder_at, created_by)
               values (%s, %s, %s, %s, %s, %s, %s, %s) on conflict (lower(sku)) do nothing returning *""",
            (new.sku.upper(), new.name, new.category, new.unit, new.price, new.cost, new.reorder_at, account.id),
        ).fetchone()
        if not product:
            old = db.execute("select sku, name, archived from public.products where lower(sku) = lower(%s)", (new.sku,)).fetchone()
            raise Problem(409, f"{old['sku']} is already used by {old['name']}{' (archived)' if old['archived'] else ''}.", "sku")
        added = product_change(product, "Added", newPrice=new.price, newCost=new.cost)
        write_log(db, by(account), "Products", "added", new.name, f"Price: {show_money(new.price)}", [added])
        return snapshot(db, account)


LABELS = {"name": "Name", "category": "Category", "unit": "Unit", "reorder_at": "Reorder at"}


@router.put("/{product_id}")
def change_details(product_id: int, details: Details, account: LoggedIn) -> Response:
    with transaction() as db:
        with changing(db, [product_id]) as products:
            old = found(products, product_id)
            sent = details.model_dump(exclude_none=True)
            changes = {key: value for key, value in sent.items() if value != old[key]}
            if changes:
                new = old | changes
                db.execute(
                    "update public.products set name = %s, category = %s, unit = %s, reorder_at = %s where id = %s",
                    (new["name"], new["category"], new["unit"], new["reorder_at"], product_id),
                )
                show = lambda value: f"{value:,}" if isinstance(value, int) else value  # noqa: E731
                detail = ", ".join(f"{LABELS[key]}: {show(old[key])} → {show(value)}" for key, value in changes.items())
                write_log(
                    db, by(account), "Products", "updated", new["name"], detail, [product_change(new, "Details changed", note=detail)]
                )
        return snapshot(db, account)


@router.put("/{product_id}/prices")
def change_prices(product_id: int, new: NewPrices, admin: Admin) -> Response:
    """Orders and invoices that exist keep the price they were made with."""
    with transaction() as db:
        with changing(db, [product_id]) as products:
            old = found(products, product_id)
            if (old["price"], old["cost"]) != (new.old_price, new.old_cost):
                raise Problem(
                    409, f"Someone just changed this price. It now sells for {show_money(old['price'])} and costs {show_money(old['cost'])}. "
                    "Close this and open it again.")
            if (old["price"], old["cost"]) == (new.price, new.cost):
                raise Problem(422, "Change at least one price.", "price")
            db.execute("update public.products set price = %s, cost = %s where id = %s", (new.price, new.cost, product_id))
            parts, more = [], {}
            if new.price != old["price"]:
                parts.append(f"Selling price: {show_money(old['price'])} → {show_money(new.price)}")
                more |= {"oldPrice": old["price"], "newPrice": new.price}
            if new.cost != old["cost"]:
                parts.append(f"Cost price: {show_money(old['cost'])} → {show_money(new.cost)}")
                more |= {"oldCost": old["cost"], "newCost": new.cost}
            write_log(
                db, by(admin), "Products", "changed the price of", old["name"], f"{', '.join(parts)} ({new.reason})",
                [product_change(old, "Price changed", **more, note=new.reason)],
            )
        return snapshot(db, admin)


@router.post("/{product_id}/stock")
def correct_stock(product_id: int, correction: Correction, account: LoggedIn, key: ChangeKey = None) -> Response:
    change = correction.change
    if change == 0:
        raise Problem(422, "Enter a whole number above 0.", "quantity")
    with transaction() as db:
        if already_saved(db, key):
            return snapshot(db, account)
        with changing(db, [product_id]) as products:
            product = found(products, product_id)
            stock = product["stock"]
            if stock + change < 0:
                raise Problem(409, f"Only {stock:,} in stock, so you can't remove {-change:,}.", "quantity")
            db.execute(
                "insert into public.stock_movements (product_id, type, change, reason, created_by) values (%s, 'Adjusted', %s, %s, %s)",
                (product_id, change, correction.reason, account.id),
            )
            write_log(
                db, by(account), "Products", "corrected stock of", product["name"],
                f"In stock: {stock:,} → {stock + change:,} ({correction.reason})",
                [product_change(product, "Stock corrected", quantity=change, note=correction.reason)],
            )
        return snapshot(db, account)


@router.put("/{product_id}/archived")
def archive(product_id: int, change: Archiving, admin: Admin) -> Response:
    """Hides a product from the list and from new orders. Its history stays."""
    with transaction() as db:
        with changing(db, [product_id]) as products:
            product = found(products, product_id)
            if product["archived"] != change.archived:
                orders = open_orders(db, product_id) if change.archived else []
                if orders:
                    raise Problem(409, f"{product['name']} is on an open order: {', '.join(orders)}.")
                db.execute("update public.products set archived = %s where id = %s", (change.archived, product_id))
                write_log(
                    db, by(admin), "Products", "archived" if change.archived else "restored", product["name"],
                    f"In stock: {product['stock']:,}", [product_change(product, "Archived" if change.archived else "Restored")],
                )
        return snapshot(db, admin)


@router.delete("/{product_id}")
def delete_product(product_id: int, admin: Admin) -> Response:
    with transaction() as db:
        with changing(db, [product_id]) as products:
            product = found(products, product_id)
            used = db.execute(
                """select exists (select from public.stock_movements where product_id = %(id)s)
                       or exists (select from public.sales_order_items where product_id = %(id)s)
                       or exists (select from public.purchase_order_items where product_id = %(id)s) as used""",
                {"id": product_id},
            ).fetchone()["used"]
            if used:
                raise Problem(409, f"{product['name']} has history, so it can only be archived.")
            db.execute("delete from public.products where id = %s", (product_id,))
            write_log(
                db, by(admin), "Products", "deleted", product["name"], f"SKU: {product['sku']}, never used",
                [product_change(product, "Deleted")],
            )
        return snapshot(db, admin)
