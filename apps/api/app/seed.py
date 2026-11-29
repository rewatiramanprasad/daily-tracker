"""Starter data. Food values are approximate per-100 g figures; replace them
with IFCT 2017 (Indian Food Composition Tables) values before launch."""

# name, protein/100g, kcal/100g, diet, serving_g, serving_label
FOODS: list[tuple[str, float, float, str, int, str]] = [
    ("Paneer", 18.0, 265, "veg", 100, "100 g"),
    ("Soya chunks (dry)", 52.0, 345, "vegan", 50, "1/2 cup dry"),
    ("Moong / toor dal (cooked)", 7.0, 116, "vegan", 150, "1 katori"),
    ("Rajma (cooked)", 8.7, 127, "vegan", 150, "1 katori"),
    ("Chana / chickpeas (cooked)", 8.9, 164, "vegan", 150, "1 katori"),
    ("Besan chilla (gram flour)", 22.0, 387, "vegan", 40, "1 chilla"),
    ("Tofu", 8.0, 76, "vegan", 100, "100 g"),
    ("Peanuts (roasted)", 26.0, 567, "vegan", 30, "1 handful"),
    ("Almonds", 21.0, 579, "vegan", 30, "1 handful"),
    ("Oats", 13.0, 389, "vegan", 40, "1 bowl dry"),
    ("Roti (whole wheat)", 8.0, 297, "vegan", 40, "1 roti"),
    ("Rice (cooked)", 2.7, 130, "vegan", 150, "1 plate"),
    ("Curd / dahi", 3.5, 61, "veg", 200, "1 bowl"),
    ("Greek yogurt", 10.0, 59, "veg", 150, "1 cup"),
    ("Milk (toned)", 3.2, 58, "veg", 250, "1 glass"),
    ("Whey protein", 78.0, 390, "veg", 30, "1 scoop"),
    ("Egg (boiled)", 13.0, 155, "eggetarian", 50, "1 egg"),
    ("Egg white", 11.0, 52, "eggetarian", 33, "1 egg white"),
    ("Chicken breast (cooked)", 31.0, 165, "nonveg", 100, "100 g"),
    ("Fish (cooked)", 20.0, 120, "nonveg", 100, "100 g"),
    ("Mutton (cooked)", 27.0, 258, "nonveg", 100, "100 g"),
]

# Created for every new user; they can add/rename later.
DEFAULT_CATEGORIES: dict[str, list[str]] = {
    "Food": ["Breakfast", "Lunch", "Dinner", "Snacks", "Groceries"],
    "Travel": ["Metro", "Cab / Auto", "Fuel", "Bus / Train", "Flight"],
    "Bills": ["Rent", "Electricity", "Mobile / Internet", "Subscriptions"],
    "Shopping": ["Clothes", "Electronics", "Home"],
    "Health": ["Medicine", "Doctor", "Gym"],
    "Miscellaneous": ["Gifts", "Entertainment", "Other"],
}
