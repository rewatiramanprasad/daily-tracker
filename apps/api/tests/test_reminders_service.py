"""Which reminders are due at a given hour (India time), given the user's day so far."""

from decimal import Decimal

from app.services.reminders import Day, due

WATER = (5, 8)  # 5 of 8 glasses


def titles(items):
    return [n.title for n in items]


def test_water_reminders_at_10_1_4_and_7_when_behind():
    day = Day(remind_water=True, remind_meals=False, water=WATER, protein=None)
    for hour in (10, 13, 16, 19):
        [n] = due(hour, day)
        assert n.title == "💧 Time for water"
        assert n.body == "5 of 8 glasses so far. Have one now!"
        assert n.url == "/habits"
    for hour in (8, 11, 21):
        assert due(hour, day) == []


def test_no_water_reminder_once_the_goal_is_met_or_without_a_water_habit():
    assert due(13, Day(remind_water=True, remind_meals=False, water=(8, 8), protein=None)) == []
    assert due(13, Day(remind_water=True, remind_meals=False, water=None, protein=None)) == []


def test_meal_reminders_at_1pm_and_9pm_with_grams_to_go():
    day = Day(remind_water=False, remind_meals=True, water=None, protein=(Decimal("41"), 70))
    [lunch] = due(13, day)
    assert lunch.title == "🥗 Log your lunch"
    assert lunch.body == "41 g of 70 g protein so far, 29 g to go."
    assert lunch.url == "/protein"
    [dinner] = due(21, day)
    assert dinner.title == "🌙 Log your dinner"


def test_meal_reminder_when_nothing_is_logged_yet():
    [n] = due(13, Day(remind_water=False, remind_meals=True, water=None, protein=(Decimal(0), 70)))
    assert n.body == "Nothing logged yet today. Your target is 70 g."


def test_no_meal_reminder_once_the_protein_goal_is_met_or_without_a_target():
    assert (
        due(21, Day(remind_water=False, remind_meals=True, water=None, protein=(Decimal(72), 70)))
        == []
    )
    assert due(21, Day(remind_water=False, remind_meals=True, water=None, protein=None)) == []


def test_both_at_1pm_and_nothing_when_switched_off():
    on = Day(remind_water=True, remind_meals=True, water=WATER, protein=(Decimal(10), 70))
    assert titles(due(13, on)) == ["💧 Time for water", "🥗 Log your lunch"]
    off = Day(remind_water=False, remind_meals=False, water=WATER, protein=(Decimal(10), 70))
    assert due(13, off) == []
