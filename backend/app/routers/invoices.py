"""Payments on invoices and bills. This only keeps a record, it doesn't move money."""

from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Response

from app.activity import show_money, write_log
from app.checks import Input, money
from app.database import ChangeKey, already_saved, transaction
from app.dependencies import LoggedIn, by
from app.problem import Problem
from app.routers.orders import TODAY
from app.snapshot import snapshot

router = APIRouter(prefix="/api/invoices")

RULE = "Enter an amount above 0, with at most 2 decimals."


class NewPayment(Input):
    amount: Annotated[Decimal, money("Amount", RULE, RULE)]
    method: Literal["Bank transfer", "Cash", "Card"]


@router.post("/{number}/payments")
def record_payment(number: str, payment: NewPayment, account: LoggedIn, key: ChangeKey = None) -> Response:
    with transaction() as db:
        if already_saved(db, key):
            return snapshot(db, account)
        invoice = db.execute("select id, kind, party_name, total from public.invoices where number = %s for update", (number,)).fetchone()
        if not invoice:
            raise Problem(404, "This invoice can't be found.")
        paid = db.execute(
            "select coalesce(sum(amount), 0) as paid from public.payments where invoice_id = %s", (invoice["id"],)
        ).fetchone()["paid"]
        left = invoice["total"] - paid
        if payment.amount > left:
            raise Problem(409, f"Only {show_money(left)} is left to pay." if left else "This is already paid in full.")
        db.execute(
            f"insert into public.payments (invoice_id, paid_on, amount, method, created_by) values (%s, {TODAY}, %s, %s, %s)",
            (invoice["id"], payment.amount, payment.method, account.id),
        )
        write_log(
            db, by(account), "Payments", "recorded a payment from" if invoice["kind"] == "customer" else "recorded a payment to",
            f"{invoice['party_name']}, {number}", f"Paid {show_money(payment.amount)}, {show_money(left - payment.amount)} left",
        )
        return snapshot(db, account)
