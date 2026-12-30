"""Products, orders, invoices, alerts and the log. Every change is saved fully, or not at all."""

import asyncio
import itertools
import threading

import psycopg
import pytest
from conftest import add, browser, logged_in, one

from app import live
from app.config import settings
from app.database import transaction

numbers = itertools.count(1)
FAR = "2099-01-01"


@pytest.fixture(scope="module")
def staff(admin):
    add(admin, "records.staff")
    return logged_in("records.staff")


def erp(client) -> dict:
    answer = client.get("/api/erp")
    assert answer.status_code == 200, answer.text
    return answer.json()


def ok(answer) -> dict:
    assert answer.status_code == 200, answer.text
    return answer.json()


def refused(answer, code: int, words: str, field: str | None = None) -> None:
    assert (answer.status_code, answer.json()["field"]) == (code, field), answer.text
    assert words in answer.json()["message"], answer.text


def product(client, stock: int = 0, **more) -> dict:
    sku = f"T-{next(numbers)}"
    new = {"sku": sku, "name": f"Thing {sku}", "category": "Test", "unit": "each", "reorderAt": 0, "price": 12.75, "cost": 5.1} | more
    data = ok(client.post("/api/products", json=new))
    made = next(p for p in data["products"] if p["sku"] == sku.upper())
    if stock:
        ok(client.post(f"/api/products/{made['id']}/stock", json={"change": stock, "reason": "Counted"}))
    return made


def stock_of(client, sku: str) -> int:
    return sum(m["change"] for m in erp(client)["movements"] if m["sku"] == sku)


def sale(client, *lines: tuple[dict, int], customer: str = "Test Shop") -> dict:
    body = {"customer": customer, "shipBy": FAR, "lines": [{"sku": p["sku"], "quantity": q, "price": p["price"]} for p, q in lines]}
    return ok(client.post("/api/sales-orders", json=body))["salesOrders"][0]


def move(client, order: dict, to: str, seen: str | None = None):
    kind = "sales-orders" if "customer" in order else "purchase-orders"
    return client.put(f"/api/{kind}/{order['number']}/status", json={"seen": seen or order["status"], "to": to})


def ready(client, order: dict) -> dict:
    ok(move(client, order, "Packing"))
    data = ok(move(client, order, "Ready to ship", "Packing"))
    return next(o for o in data["salesOrders"] if o["number"] == order["number"])


def test_staff_and_the_demo_stay_inside_their_rights(admin, staff, monkeypatch):
    thing = product(staff, stock=3)
    path = f"/api/products/{thing['id']}"
    prices = {"price": 1, "cost": 1, "oldPrice": 12.75, "oldCost": 5.1, "reason": "x"}
    for method, url, body in [
        ("PUT", f"{path}/prices", prices), ("PUT", f"{path}/archived", {"archived": True}), ("DELETE", path, None),
        ("POST", "/api/exports", {"kind": "products", "contents": "x"}),
    ]:
        assert staff.request(method, url, json=body).status_code == 403
        assert browser().request(method, url, json=body).status_code == 401
    assert browser().get("/api/erp").status_code == browser().get("/api/live").status_code == 401
    assert erp(staff)["activity"] == [] and erp(admin)["activity"]

    monkeypatch.setattr(settings(), "demo_login", True)
    demo = browser()
    assert demo.post("/api/demo").status_code == 200
    assert erp(demo)["products"] and erp(demo)["activity"] == []
    before = one("select count(*) from public.activity_log")
    # Every request that changes something, also ones added later.
    from app.main import app
    for route, operations in app.openapi()["paths"].items():
        for method in set(operations) - {"get"}:
            if route.startswith("/api/") and route not in ("/api/login", "/api/logout", "/api/setup", "/api/demo"):
                url = route.replace("{product_id}", str(thing["id"])).replace("{number}", "SO-0001").replace("{user_id}", "0" * 32)
                assert demo.request(method, url, json={}).status_code in (403, 422), route
    refused(demo.post(f"{path}/stock", json={"change": 1, "reason": "x"}), 403, "view only")
    assert one("select count(*) from public.activity_log") == before


def test_products(admin, staff):
    thing = product(admin)
    path = f"/api/products/{thing['id']}"
    assert (thing["price"], thing["cost"]) == (12.75, 5.1)
    again = {k: thing[k] for k in ("sku", "name", "category", "unit", "reorderAt", "price", "cost")}
    refused(admin.post("/api/products", json=again | {"sku": thing["sku"].lower()}), 409, "already used by Thing", "sku")
    for field, value, words in [("price", 0, "must be more than $0.00"), ("cost", 1.234, "2 decimals"), ("price", None, "Use numbers"),
                                ("name", " ", "Enter a product name"), ("reorderAt", 1.5, "whole number"), ("cost", -1, "Use numbers")]:
        refused(admin.post("/api/products", json=again | {"sku": "NEVER", field: value}), 422, words, field)

    # Two people change different things: both stay.
    ok(admin.put(path, json={"name": "New name"}))
    data = ok(staff.put(path, json={"reorderAt": 1500}))
    now = next(p for p in data["products"] if p["id"] == thing["id"])
    assert (now["name"], now["reorderAt"], now["category"]) == ("New name", 1500, "Test")
    assert erp(admin)["activity"][0]["detail"] == "Reorder at: 0 → 1,500"

    prices = {"price": 20.5, "cost": 5.1, "oldPrice": 12.75, "oldCost": 5.1, "reason": "Supplier"}
    entry = ok(admin.put(f"{path}/prices", json=prices))["activity"][0]
    assert entry["detail"] == "Selling price: $12.75 → $20.50 (Supplier)"
    assert (entry["products"][0]["oldPrice"], entry["products"][0]["newPrice"]) == (12.75, 20.5)
    refused(admin.put(f"{path}/prices", json=prices | {"price": 30}), 409, "It now sells for $20.50")
    refused(admin.put(f"{path}/prices", json=prices | {"reason": ""}), 422, "Enter a reason", "reason")
    refused(admin.put(f"{path}/prices", json=prices | {"oldPrice": 20.5}), 422, "at least one", "price")

    ok(admin.delete(path))
    assert admin.delete(path).status_code == 404
    used = product(admin, stock=1)
    refused(admin.delete(f"/api/products/{used['id']}"), 409, "can only be archived")


def test_stock_and_alerts(admin, staff):
    thing = product(admin, stock=10, reorderAt=5)
    path = f"/api/products/{thing['id']}/stock"
    alert = lambda client: next(((a["level"], a["read"]) for a in erp(client)["alerts"] if a["sku"] == thing["sku"]), None)  # noqa: E731
    change = lambda n: ok(staff.post(path, json={"change": n, "reason": "x"}))  # noqa: E731
    refused(staff.post(path, json={"change": -11, "reason": "x"}), 409, "Only 10 in stock", "quantity")
    refused(staff.post(path, json={"change": 0, "reason": "x"}), 422, "above 0", "quantity")
    assert alert(admin) is None
    change(-5)
    assert alert(admin) == alert(staff) == ("low", False)
    ok(staff.post("/api/alerts/read", json={"sku": thing["sku"]}))
    assert (alert(staff), alert(admin)) == (("low", True), ("low", False))
    change(-1)
    assert alert(staff) == ("low", True)  # Still low, so no new alert.
    change(-4)
    assert alert(staff) == ("out", False)
    change(2)
    assert alert(staff) == ("low", False)
    change(20)
    assert alert(staff) is None


def test_selling(admin, staff):
    a, b = product(admin, stock=10), product(admin, stock=5, price=0.1)
    order = sale(staff, (b, 3), (a, 2), (a, 1), customer="  Corner Cafe ")
    assert (order["customer"], order["status"]) == ("Corner Cafe", "New")
    assert sale(staff, (a, 1), customer="CORNER cafe")["customer"] == "Corner Cafe"
    ok(admin.put(f"/api/products/{a['id']}/archived", json={"archived": False}))
    refused(admin.put(f"/api/products/{a['id']}/archived", json={"archived": True}), 409, order["number"])
    refused(move(staff, order, "Shipped"), 409, "can't be changed that way")
    order = ready(staff, order)
    refused(move(staff, order, "Shipped", "Packing"), 409, "It is now Ready to ship")

    data = ok(move(staff, order, "Shipped"))
    invoice = data["invoices"][0]
    assert (invoice["order"], invoice["total"], invoice["kind"]) == (order["number"], 38.55, "customer")
    assert (stock_of(staff, a["sku"]), stock_of(staff, b["sku"])) == (7, 2)
    entry = erp(admin)["activity"][0]
    assert (entry["action"], len(entry["products"]), entry["person"]) == ("shipped", 3, "Records.Staff")
    refused(move(staff, order, "Shipped"), 409, "It is now Shipped")
    refused(move(staff, order, "Cancelled", "Shipped"), 409, "can't be changed")

    pay = f"/api/invoices/{invoice['number']}/payments"
    refused(staff.post(pay, json={"amount": 38.56, "method": "Cash"}), 409, "Only $38.55 is left to pay.")
    for amount in (0, -1, 1.234, None):
        refused(staff.post(pay, json={"amount": amount, "method": "Cash"}), 422, "Enter an amount above 0", "amount")
    ok(staff.post(pay, json={"amount": 0.1, "method": "Card"}))
    data = ok(staff.post(pay, json={"amount": 38.45, "method": "Cash"}))
    assert [p["amount"] for p in data["invoices"][0]["payments"]] == [0.1, 38.45]
    refused(staff.post(pay, json={"amount": 0.01, "method": "Cash"}), 409, "already paid")


def test_buying(staff):
    thing = product(staff, reorderAt=5)
    body = {"supplier": "Test Supply", "expected": FAR, "lines": [{"sku": thing["sku"], "quantity": 40, "price": 5.1}]}
    for change, words in [({"supplier": ""}, "Enter a supplier"), ({"expected": ""}, "Choose an expected date"), ({"lines": []}, "at least one"),
                          ({"lines": [body["lines"][0] | {"quantity": 0}]}, "whole number"), ({"lines": [body["lines"][0] | {"price": 0}]}, "Each price must be")]:
        answer = staff.post("/api/purchase-orders", json=body | change)
        assert answer.status_code == 422 and words in answer.json()["message"], answer.text
    order = ok(staff.post("/api/purchase-orders", json=body))["purchaseOrders"][0]
    data = ok(move(staff, order, "Received"))
    assert (data["invoices"][0]["kind"], data["invoices"][0]["total"]) == ("supplier", 204)
    assert stock_of(staff, thing["sku"]) == 40
    refused(move(staff, order, "Received"), 409, "It is now Received")


def together(*actions) -> list[int]:
    codes = []
    threads = [threading.Thread(target=lambda act=act: codes.append(act().status_code)) for act in actions]
    [t.start() for t in threads]
    [t.join() for t in threads]
    return sorted(codes)


def test_two_people_at_the_same_moment(admin, staff):
    # The last stock goes to one order only, and the other saves nothing at all.
    a, b = product(admin, stock=5), product(admin, stock=5)
    first, second = ready(admin, sale(admin, (a, 5), (b, 1))), ready(admin, sale(admin, (b, 1), (a, 5)))
    invoices = one("select count(*) from public.invoices")
    assert together(lambda: move(admin, first, "Shipped"), lambda: move(staff, second, "Shipped")) == [200, 409]
    assert (stock_of(admin, a["sku"]), stock_of(admin, b["sku"])) == (0, 4)
    assert one("select count(*) from public.invoices") == invoices + 1

    # A double click ships once.
    third = ready(admin, sale(admin, (b, 1)))
    assert together(*[lambda: move(admin, third, "Shipped")] * 3) == [200, 409, 409]
    # Paid in full twice.
    pay = f"/api/invoices/{erp(admin)['invoices'][0]['number']}/payments"
    assert together(*[lambda c=c: c.post(pay, json={"amount": 12.75, "method": "Cash"}) for c in (admin, staff)]) == [200, 409]
    # Orders made together get their own numbers.
    body = {"customer": "Rush", "shipBy": FAR, "lines": [{"sku": b["sku"], "quantity": 1, "price": 1}]}
    assert together(*[lambda c=c: c.post("/api/sales-orders", json=body) for c in (admin, staff) * 3]) == [200] * 6
    found = [o["number"] for o in erp(admin)["salesOrders"]]
    assert len(set(found)) == len(found)


def test_nothing_is_half_saved(admin, monkeypatch):
    thing = product(admin, stock=5)
    order = ready(admin, sale(admin, (thing, 5)))
    tables = ("activity_log", "stock_movements", "invoices")
    count = lambda: [one(f"select count(*) from public.{t}") for t in tables] + [one("select last_number from public.counters where name = 'invoice'")]  # noqa: E731
    before = count()

    def broken(*_, **__):
        raise psycopg.OperationalError("lost")

    monkeypatch.setattr("app.routers.orders.write_log", broken)
    refused(move(admin, order, "Shipped"), 503, "Lost the connection")
    assert count() == before
    assert next(o["status"] for o in erp(admin)["salesOrders"] if o["number"] == order["number"]) == "Ready to ship"


def test_downloads_share_one_count(admin, staff):
    first = ok(admin.post("/api/exports", json={"kind": "products", "contents": "Weekly"}))
    assert first["activity"][0]["record"] == f"ERP-{first['lastExport']:03}-{first['today']}.csv"
    assert ok(admin.post("/api/exports", json={"kind": "products", "contents": "Weekly"}))["lastExport"] == first["lastExport"] + 1
    ok(staff.post("/api/exports", json={"kind": "all", "contents": "All data", "name": "ERP-Report-2026-12-30.zip"}))
    assert staff.post("/api/exports", json={"kind": "all", "contents": "x", "name": "../../evil"}).status_code == 422


def test_a_live_signal_after_any_change(admin):
    live.start()

    async def heard(change) -> bool:
        signals = live.signals()
        await anext(signals)
        await asyncio.sleep(1)
        next(iter(live._screens))[1].clear()
        await asyncio.to_thread(change)
        try:
            return await asyncio.wait_for(anext(signals), 3) == "data: changed\n\n"
        except TimeoutError:
            return False
        finally:
            await signals.aclose()

    def by_hand():
        """As in Supabase's Table Editor."""
        with transaction() as db:
            db.execute("update public.products set name = name || '!' where id = (select max(id) from public.products)")

    assert asyncio.run(heard(by_hand))
    assert asyncio.run(heard(lambda: ok(admin.post("/api/alerts/read", json={}))))
    assert not asyncio.run(heard(lambda: erp(admin)))
    assert not live._screens


def test_the_same_change_sent_again_is_saved_once(admin, staff):
    thing = product(admin, stock=10)
    path, body = f"/api/products/{thing['id']}/stock", {"change": -1, "reason": "x"}
    key = {"x-change-key": "00000000-0000-4000-8000-000000000001"}
    refused(staff.post(path, json=body | {"change": -99}, headers=key), 409, "Only 10", "quantity")  # Not saved, so the key is still free.
    assert together(*[lambda: staff.post(path, json=body, headers=key)] * 3) == [200] * 3
    assert stock_of(admin, thing["sku"]) == 9
    order = {"customer": "Once", "shipBy": FAR, "lines": [{"sku": thing["sku"], "quantity": 1, "price": 1}]}
    key = {"x-change-key": "00000000-0000-4000-8000-000000000002"}
    [ok(staff.post("/api/sales-orders", json=order, headers=key)) for _ in range(2)]
    assert len([o for o in erp(staff)["salesOrders"] if o["customer"] == "Once"]) == 1


def test_the_database_keeps_finished_orders_as_they_are(admin):
    thing = product(admin, stock=5)
    order = ready(admin, sale(admin, (thing, 5)))
    ok(move(admin, order, "Shipped"))
    line = "(select id from public.sales_orders where number = %s)"
    for query in (
        "update public.sales_orders set status = 'New' where number = %s",
        f"update public.sales_order_items set quantity = 1 where sales_order_id = {line}",
        f"delete from public.sales_order_items where sales_order_id = {line}",
        f"insert into public.sales_order_items (sales_order_id, product_id, quantity, price) select {line}, max(id), 1, 1 from public.products",
    ):
        with pytest.raises(psycopg.errors.RaiseException), transaction() as db:
            db.execute(query, (order["number"],))
