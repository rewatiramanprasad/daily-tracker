"""Payee names from GPay / bank exports.

`payee_key` turns "SHARMA  Kirana." and "Sharma Kirana" into one key, so the app can
remember what you chose for a shop. `keyword_category` guesses a default category
for well-known names (Swiggy, Uber…) the first time you pay them.
"""

import re

# Company suffixes that UPI names carry but people don't think of as part of the name.
_NOISE = {"pvt", "private", "ltd", "limited", "llp", "inc", "india", "co"}

# (words in the payee name) -> (top category, subcategory) from the default categories.
_KEYWORDS: list[tuple[set[str], tuple[str, str]]] = [
    ({"swiggy", "zomato", "dominos", "mcdonalds", "kfc", "eatsure"}, ("Food", "Snacks")),
    (
        {"blinkit", "zepto", "bigbasket", "instamart", "dmart", "jiomart", "grofers"},
        ("Food", "Groceries"),
    ),
    ({"uber", "ola", "rapido", "namma"}, ("Travel", "Cab / Auto")),
    ({"dmrc", "metro"}, ("Travel", "Metro")),
    ({"irctc", "redbus", "abhibus"}, ("Travel", "Bus / Train")),
    ({"petrol", "fuel", "hpcl", "bpcl", "iocl", "oil"}, ("Travel", "Fuel")),
    ({"indigo", "akasa", "spicejet", "airindia"}, ("Travel", "Flight")),
    ({"jio", "airtel", "vodafone", "vi", "bsnl", "act"}, ("Bills", "Mobile / Internet")),
    ({"netflix", "spotify", "hotstar", "prime", "youtube"}, ("Bills", "Subscriptions")),
    ({"electricity", "bses", "tata power", "tpddl", "bescom"}, ("Bills", "Electricity")),
    ({"pharmacy", "apollo", "pharmeasy", "netmeds", "1mg", "medplus"}, ("Health", "Medicine")),
    ({"myntra", "ajio"}, ("Shopping", "Clothes")),
    ({"cult", "cultfit"}, ("Health", "Gym")),
]


def _words(name: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", name.casefold())


def payee_key(name: str) -> str:
    """Lower case, punctuation and company suffixes removed, single spaces, at most 100 chars."""
    words = [w for w in _words(name) if w not in _NOISE] or _words(name)
    return " ".join(words)[:100]


def keyword_category(name: str) -> tuple[str, str] | None:
    """A (top, sub) category for a well-known payee, matching whole words only."""
    words = _words(name)
    joined = f" {' '.join(words)} "
    for keywords, category in _KEYWORDS:
        for kw in keywords:
            if f" {kw} " in joined:
                return category
    return None
