"""Daily reminders: which notifications are due at a given hour (India time)."""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal

IST = timezone(timedelta(hours=5, minutes=30), "IST")

WATER_HOURS = {10, 13, 16, 19}
MEAL_HOURS = {13: ("🥗 Log your lunch", "lunch"), 21: ("🌙 Log your dinner", "dinner")}


@dataclass(frozen=True)
class Day:
    remind_water: bool
    remind_meals: bool
    water: tuple[int, int] | None  # (count, target) for the "Water" habit, if any
    protein: tuple[Decimal, int] | None  # (eaten g, target g), if a target is set


@dataclass(frozen=True)
class Notification:
    title: str
    body: str
    url: str
    tag: str


def _grams(g: Decimal | int) -> str:
    return f"{Decimal(g).quantize(Decimal('0.1')).normalize():f} g"


def due(hour: int, day: Day) -> list[Notification]:
    out: list[Notification] = []
    if day.remind_water and hour in WATER_HOURS and day.water:
        count, target = day.water
        if count < target:
            out.append(
                Notification(
                    "💧 Time for water",
                    f"{count} of {target} glasses so far. Have one now!",
                    "/habits",
                    "water",
                )
            )
    if day.remind_meals and hour in MEAL_HOURS and day.protein:
        eaten, target = day.protein
        if eaten < target:
            title, meal = MEAL_HOURS[hour]
            body = (
                f"Nothing logged yet today. Your target is {target} g."
                if eaten == 0
                else f"{_grams(eaten)} of {target} g protein so far, "
                f"{_grams(target - eaten)} to go."
            )
            out.append(Notification(title, body, "/protein", meal))
    return out


def now_ist() -> datetime:
    return datetime.now(UTC).astimezone(IST)
