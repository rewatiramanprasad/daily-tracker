"""Outfit colour of the day, from traditional Indian associations (just for fun).

Each weekday belongs to a planet with its colours (Monday: Moon, white…). Each zodiac sign
has a ruling planet and its own lucky colours. We suggest the day's colour, prefer one that
is lucky for the sign too, and add a sign colour as an accent.
"""

from dataclasses import dataclass
from datetime import date
from enum import StrEnum


class ZodiacSign(StrEnum):
    aries = "aries"
    taurus = "taurus"
    gemini = "gemini"
    cancer = "cancer"
    leo = "leo"
    virgo = "virgo"
    libra = "libra"
    scorpio = "scorpio"
    sagittarius = "sagittarius"
    capricorn = "capricorn"
    aquarius = "aquarius"
    pisces = "pisces"


@dataclass(frozen=True)
class Colour:
    name: str
    hex: str


WHITE = Colour("White", "#F8FAFC")
SILVER = Colour("Silver", "#C0C0C0")
RED = Colour("Red", "#DC2626")
MAROON = Colour("Maroon", "#7F1D1D")
GREEN = Colour("Green", "#16A34A")
LIGHT_GREEN = Colour("Light green", "#86EFAC")
YELLOW = Colour("Yellow", "#FACC15")
SAFFRON = Colour("Saffron", "#FF9933")
PINK = Colour("Pink", "#EC4899")
CREAM = Colour("Cream", "#FFF8E7")
BLACK = Colour("Black", "#111827")
NAVY = Colour("Navy blue", "#1E3A8A")
ORANGE = Colour("Orange", "#F97316")
GOLD = Colour("Gold", "#D4A017")

# date.weekday(): Monday = 0
WEEKDAYS: list[tuple[str, str, tuple[Colour, Colour]]] = [
    ("Monday", "Moon", (WHITE, SILVER)),
    ("Tuesday", "Mars", (RED, MAROON)),
    ("Wednesday", "Mercury", (GREEN, LIGHT_GREEN)),
    ("Thursday", "Jupiter", (YELLOW, SAFFRON)),
    ("Friday", "Venus", (PINK, CREAM)),
    ("Saturday", "Saturn", (BLACK, NAVY)),
    ("Sunday", "Sun", (ORANGE, GOLD)),
]

SIGN_PLANET: dict[ZodiacSign, str] = {
    ZodiacSign.aries: "Mars",
    ZodiacSign.taurus: "Venus",
    ZodiacSign.gemini: "Mercury",
    ZodiacSign.cancer: "Moon",
    ZodiacSign.leo: "Sun",
    ZodiacSign.virgo: "Mercury",
    ZodiacSign.libra: "Venus",
    ZodiacSign.scorpio: "Mars",
    ZodiacSign.sagittarius: "Jupiter",
    ZodiacSign.capricorn: "Saturn",
    ZodiacSign.aquarius: "Saturn",
    ZodiacSign.pisces: "Jupiter",
}

SIGN_COLOURS: dict[ZodiacSign, tuple[Colour, Colour]] = {
    ZodiacSign.aries: (RED, Colour("Coral", "#FF7F50")),
    ZodiacSign.taurus: (GREEN, PINK),
    ZodiacSign.gemini: (YELLOW, LIGHT_GREEN),
    ZodiacSign.cancer: (WHITE, SILVER),
    ZodiacSign.leo: (GOLD, ORANGE),
    ZodiacSign.virgo: (GREEN, Colour("Beige", "#D6C7A1")),
    ZodiacSign.libra: (PINK, Colour("Light blue", "#7DD3FC")),
    ZodiacSign.scorpio: (MAROON, RED),
    ZodiacSign.sagittarius: (Colour("Purple", "#7E22CE"), YELLOW),
    ZodiacSign.capricorn: (Colour("Brown", "#78350F"), BLACK),
    ZodiacSign.aquarius: (Colour("Electric blue", "#2563EB"), Colour("Turquoise", "#14B8A6")),
    ZodiacSign.pisces: (Colour("Sea green", "#2E8B57"), Colour("Lavender", "#C4B5FD")),
}


@dataclass(frozen=True)
class Outfit:
    weekday: str
    planet: str
    wear: Colour  # main colour
    accent: Colour | None  # a touch of the sign's colour; None without a sign
    day_colours: tuple[Colour, ...]
    sign_colours: tuple[Colour, ...]
    planet_day: bool  # the sign's ruling planet rules today


def outfit_for(sign: ZodiacSign | None, day: date) -> Outfit:
    weekday, planet, day_colours = WEEKDAYS[day.weekday()]
    if sign is None:
        return Outfit(weekday, planet, day_colours[0], None, day_colours, (), False)

    sign_colours = SIGN_COLOURS[sign]
    sign_names = {c.name for c in sign_colours}
    wear = next((c for c in day_colours if c.name in sign_names), day_colours[0])
    accent = next(c for c in sign_colours if c.name != wear.name)
    return Outfit(
        weekday=weekday,
        planet=planet,
        wear=wear,
        accent=accent,
        day_colours=day_colours,
        sign_colours=sign_colours,
        planet_day=SIGN_PLANET[sign] == planet,
    )
