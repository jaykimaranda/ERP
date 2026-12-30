"""What people may send. The screens check first, so these are the second line."""

from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Annotated, Any

from pydantic import BaseModel, BeforeValidator, ConfigDict
from pydantic.alias_generators import to_camel

MONEY_RULE = "Use numbers only, with at most 2 decimals, such as 12.50."


class Input(BaseModel):
    """The screens write reorderAt, Python writes reorder_at."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


def money(label: str, rule: str = MONEY_RULE, zero: str | None = None) -> BeforeValidator:
    def check(value: Any) -> Decimal:
        try:
            # Through text, because 12.75 as a float isn't exactly 12.75.
            amount = Decimal(str(value))
        except InvalidOperation:
            raise ValueError(rule) from None
        if not amount.is_finite() or amount < 0 or amount >= 10**10 or amount != round(amount, 2):
            raise ValueError(rule)
        if amount == 0:
            raise ValueError(zero or f"{label} must be more than $0.00.")
        return round(amount, 2)

    return BeforeValidator(check)


def whole(message: str, low: int, high: int = 1_000_000_000) -> BeforeValidator:
    def check(value: Any) -> int:
        if isinstance(value, bool) or not isinstance(value, int | float) or value != value or value not in range(low, high + 1):
            raise ValueError(message)
        return int(value)

    return BeforeValidator(check)


def text(missing: str | None, longest: int = 200) -> BeforeValidator:
    def check(value: Any) -> str:
        clean = value.strip() if isinstance(value, str) else ""
        if not clean and missing:
            raise ValueError(missing)
        if len(clean) > longest:
            raise ValueError(f"Use {longest} characters or fewer.")
        return clean

    return BeforeValidator(check)


def day(missing: str) -> BeforeValidator:
    def check(value: Any) -> date:
        try:
            return date.fromisoformat(value)
        except (TypeError, ValueError):
            raise ValueError(missing) from None

    return BeforeValidator(check)


SellingPrice = Annotated[Decimal, money("Selling price")]
CostPrice = Annotated[Decimal, money("Cost price")]
EachPrice = Annotated[Decimal, money("Each price")]
Quantity = Annotated[int, whole("Each quantity must be a whole number above 0.", 1, 1_000_000)]
