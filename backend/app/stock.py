"""Products with their stock, locked while they change, and the alerts that follow from it."""

from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from typing import Any

from app.activity import Db

Products = dict[int, dict[str, Any]]

SEVERITY = {"ok": 0, "low": 1, "out": 2}


def _level(product: dict[str, Any]) -> str:
    if product["archived"] or product["stock"] > product["reorder_at"]:
        return "ok"
    return "out" if product["stock"] <= 0 else "low"


def _read(db: Db, ids: list[int]) -> Products:
    rows = db.execute(
        """select p.*, coalesce((select sum(change) from public.stock_movements m where m.product_id = p.id), 0)::int as stock
           from public.products p where p.id = any(%s) order by p.id""",
        (ids,),
    ).fetchall()
    return {row["id"]: row for row in rows}


@contextmanager
def changing(db: Db, ids: Iterable[int]) -> Iterator[Products]:
    """Gives the products as they are now. Nobody else can change them until this is saved.

    A product alerts once when it becomes low, and once more when it runs out.
    The alert goes away when the product is restocked.
    """
    wanted = sorted(set(ids))
    # Always in the same order, so two people never wait for each other. Stock is
    # read after this, in a query of its own, or it could still be the old number.
    db.execute("select 1 from public.products where id = any(%s) order by id for update", (wanted,))
    before = _read(db, wanted)
    yield before
    for product_id, product in _read(db, wanted).items():
        was, now = _level(before[product_id]), _level(product)
        if was == now:
            continue
        if now == "ok":
            db.execute("delete from public.stock_alerts where product_id = %s", (product_id,))
        elif SEVERITY[now] > SEVERITY[was]:
            db.execute(
                """insert into public.stock_alerts (product_id, level) values (%s, %s)
                   on conflict (product_id) do update set level = excluded.level, read_by = '{}', created_at = now()""",
                (product_id, now),
            )
        else:  # Some stock came in, but not enough. That needs no new alert.
            db.execute("update public.stock_alerts set level = %s where product_id = %s", (now, product_id))
