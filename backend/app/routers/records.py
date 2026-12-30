"""Reading everything, live updates, alerts and downloads."""

from typing import Annotated, Literal

from fastapi import APIRouter, Response
from fastapi.responses import StreamingResponse
from pydantic import StringConstraints

from app.activity import write_log
from app.checks import Input, text
from app.database import transaction
from app.dependencies import LoggedIn, by
from app.live import signals
from app.problem import Problem
from app.snapshot import snapshot

router = APIRouter(prefix="/api")


@router.get("/erp")
def read_everything(account: LoggedIn) -> Response:
    with transaction() as db:
        return snapshot(db, account)


@router.get("/live")
async def live(_: LoggedIn) -> StreamingResponse:
    # no-transform: otherwise the screens' server holds signals back to compress them.
    return StreamingResponse(signals(), media_type="text/event-stream", headers={"Cache-Control": "no-store, no-transform"})


class ReadAlerts(Input):
    """One product's alert, or all of them."""

    sku: str | None = None


@router.post("/alerts/read")
def read_alerts(which: ReadAlerts, account: LoggedIn) -> Response:
    with transaction() as db:
        db.execute(
            """update public.stock_alerts a set read_by = array_append(read_by, %(me)s::uuid) from public.products p
               where p.id = a.product_id and (%(sku)s::text is null or p.sku = %(sku)s) and not %(me)s::uuid = any(read_by)""",
            {"me": account.id, "sku": which.sku},
        )
        return snapshot(db, account)


DAY = r"\d{4}-\d{2}-\d{2}"


class Export(Input):
    kind: Literal["products", "all"]
    # Products get their name here, from the shared count.
    name: Annotated[str, StringConstraints(pattern=rf"^ERP-Report-{DAY}(-to-{DAY})?\.zip$")] | None = None
    contents: Annotated[str, text("Say what is in the file.")]


@router.post("/exports")
def record_export(export: Export, account: LoggedIn) -> Response:
    """Remembers which file was downloaded and what is in it."""
    with transaction() as db:
        name = export.name
        if export.kind == "products":
            if account.role != "admin":
                raise Problem(403, "Only admins can do this.")
            row = db.execute(
                "select public.next_number('export') || '-' || (now() at time zone timezone)::date || '.csv' as name from public.settings"
            ).fetchone()
            name = row["name"]
        if not name:
            raise Problem(422, "This file has no name.")
        write_log(db, by(account), "Exports", "exported", name, export.contents)
        return snapshot(db, account)
