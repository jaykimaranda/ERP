"""The activity log. Always written in the same transaction as the change itself."""

from decimal import Decimal
from typing import Any

from psycopg import Connection
from psycopg.types.json import Jsonb

Db = Connection[dict[str, Any]]


def show_money(amount: Decimal) -> str:
    return f"${amount:,.2f}"


def product_change(product: dict[str, Any], what: str, **more: Any) -> dict[str, Any]:
    """What happened to one product, for the products download. The names are as they were then."""
    change = {key: product[key] for key in ("sku", "name", "category", "unit")} | {"what": what}
    return change | {key: float(value) if isinstance(value, Decimal) else value for key, value in more.items()}


def write_log(
    db: Db, by: tuple[str, str], area: str, action: str, record: str, detail: str = "", products: list[dict[str, Any]] | None = None
) -> None:
    """`by` is the id and name of the person."""
    db.execute(
        "insert into public.activity_log (user_id, person, area, action, record, detail, products) values (%s, %s, %s, %s, %s, %s, %s)",
        (*by, area, action, record, detail, Jsonb(products) if products else None),
    )
