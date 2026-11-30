from decimal import Decimal

import pytest

from app.models import DietType, Food, ProteinGoal
from app.services.protein import daily_target_g, suggest_combo


def food(name, protein, diet, serving_g=100):
    return Food(
        name=name,
        protein_per_100g=Decimal(protein),
        calories_per_100g=Decimal(100),
        diet_type=diet,
        serving_g=serving_g,
        serving_label="x",
    )


@pytest.mark.parametrize(
    ("weight", "goal", "expected"),
    [
        ("70", ProteinGoal.standard, 70),  # the 1 g/kg rule
        ("70", ProteinGoal.maintenance, 56),
        ("70", ProteinGoal.active, 84),
        ("70", ProteinGoal.muscle_gain, 112),
        ("62.5", ProteinGoal.standard, 62),  # rounds half to even
    ],
)
def test_daily_target(weight, goal, expected):
    assert daily_target_g(Decimal(weight), goal) == expected


CATALOGUE = [
    food("Chicken", 30, DietType.nonveg),
    food("Egg", 13, DietType.eggetarian),
    food("Paneer", 18, DietType.veg),
    food("Dal", 7, DietType.vegan, serving_g=150),
]


def test_veg_user_never_gets_egg_or_meat():
    names = {s.food.name for s in suggest_combo(CATALOGUE, DietType.veg, Decimal(200))}
    assert names == {"Paneer", "Dal"}


def test_vegan_user_gets_only_vegan():
    names = {s.food.name for s in suggest_combo(CATALOGUE, DietType.vegan, Decimal(200))}
    assert names == {"Dal"}


def test_nonveg_user_can_get_everything():
    names = {s.food.name for s in suggest_combo(CATALOGUE, DietType.nonveg, Decimal(500))}
    assert names == {"Chicken", "Egg", "Paneer", "Dal"}


def test_picks_highest_protein_first_and_stops_when_covered():
    picks = suggest_combo(CATALOGUE, DietType.nonveg, Decimal(25))
    assert [(p.food.name, p.servings) for p in picks] == [("Chicken", 1)]
    assert picks[0].protein_g == Decimal(30)


def test_caps_servings_per_food_to_keep_variety():
    picks = suggest_combo(CATALOGUE, DietType.veg, Decimal(40))
    # Paneer 18 g x 2 = 36 g (capped at 2), then dal covers the rest
    assert [(p.food.name, p.servings) for p in picks] == [("Paneer", 2), ("Dal", 1)]


def test_nothing_to_suggest_when_goal_met():
    assert suggest_combo(CATALOGUE, DietType.veg, Decimal(0)) == []
    assert suggest_combo(CATALOGUE, DietType.veg, Decimal(-5)) == []


def test_fridge_foods_come_first_so_they_get_used():
    fridge = {id(CATALOGUE[3])}  # dal is in the fridge
    picks = suggest_combo(CATALOGUE, DietType.veg, Decimal(10), prefer=lambda f: id(f) in fridge)
    # Dal (10.5 g per serving) covers it, even though paneer has more protein.
    assert [(p.food.name, p.servings) for p in picks] == [("Dal", 1)]


def test_fridge_foods_still_respect_diet():
    picks = suggest_combo(CATALOGUE, DietType.veg, Decimal(20), prefer=lambda f: f.name == "Egg")
    assert "Egg" not in {p.food.name for p in picks}
