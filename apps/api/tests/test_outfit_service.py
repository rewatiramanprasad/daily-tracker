import re
from datetime import date

import pytest

from app.services.outfit import SIGN_COLOURS, SIGN_PLANET, ZodiacSign, outfit_for

MONDAY = date(2026, 11, 30)
THURSDAY = date(2026, 12, 3)
SUNDAY = date(2026, 11, 29)


def test_every_sign_has_a_planet_and_two_colours():
    for sign in ZodiacSign:
        assert SIGN_PLANET[sign]
        assert len(SIGN_COLOURS[sign]) == 2
        for c in SIGN_COLOURS[sign]:
            assert re.fullmatch(r"#[0-9A-F]{6}", c.hex)


def test_weekday_colour_without_a_sign():
    o = outfit_for(None, MONDAY)
    assert (o.weekday, o.planet) == ("Monday", "Moon")
    assert o.wear.name == "White"
    assert o.accent is None
    assert o.planet_day is False


def test_sunday_is_the_suns_day():
    o = outfit_for(None, SUNDAY)
    assert (o.planet, o.wear.name) == ("Sun", "Orange")


def test_sign_adds_its_own_lucky_colour_as_an_accent():
    o = outfit_for(ZodiacSign.leo, MONDAY)
    assert o.wear.name == "White"
    assert o.accent.name == "Gold"
    assert o.planet_day is False


def test_a_colour_lucky_for_both_day_and_sign_is_worn():
    # Thursday (Jupiter): yellow, saffron. Sagittarius: purple, yellow.
    o = outfit_for(ZodiacSign.sagittarius, THURSDAY)
    assert o.wear.name == "Yellow"
    assert o.accent.name == "Purple"


def test_marks_the_day_ruled_by_your_planet():
    assert outfit_for(ZodiacSign.cancer, MONDAY).planet_day is True  # Moon
    assert outfit_for(ZodiacSign.sagittarius, THURSDAY).planet_day is True  # Jupiter


@pytest.mark.parametrize("sign", list(ZodiacSign))
def test_accent_is_never_the_same_as_the_main_colour(sign):
    for d in range(7):
        o = outfit_for(sign, date(2026, 11, 23 + d))
        assert o.accent.name != o.wear.name
