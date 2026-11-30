import math
from collections.abc import Callable
from dataclasses import dataclass
from decimal import Decimal

from app.models import DietType, Food, ProteinGoal

GRAMS_PER_KG: dict[ProteinGoal, Decimal] = {
    ProteinGoal.maintenance: Decimal("0.8"),
    ProteinGoal.standard: Decimal("1.0"),
    ProteinGoal.active: Decimal("1.2"),
    ProteinGoal.muscle_gain: Decimal("1.6"),
}

# Which food diet types each user diet type may eat.
ALLOWED_DIETS: dict[DietType, set[DietType]] = {
    DietType.vegan: {DietType.vegan},
    DietType.veg: {DietType.vegan, DietType.veg},
    DietType.eggetarian: {DietType.vegan, DietType.veg, DietType.eggetarian},
    DietType.nonveg: set(DietType),
}

MAX_SERVINGS_PER_FOOD = 2


def daily_target_g(weight_kg: Decimal, goal: ProteinGoal) -> int:
    return round(weight_kg * GRAMS_PER_KG[goal])


def protein_in(food: Food, quantity_g: int) -> Decimal:
    return Decimal(food.protein_per_100g) * quantity_g / 100


@dataclass
class Suggestion:
    food: Food
    servings: int
    protein_g: Decimal


def suggest_combo(
    foods: list[Food],
    diet: DietType,
    remaining_g: Decimal,
    prefer: Callable[[Food], bool] = lambda _food: False,
) -> list[Suggestion]:
    """Greedy: pick the most protein-dense foods (per serving) the user can eat,
    up to MAX_SERVINGS_PER_FOOD each, until the remaining protein is covered.
    Mixes several foods rather than "eat 5 scoops of whey".
    Foods where `prefer` is true (already in the fridge) are picked first."""
    if remaining_g <= 0:
        return []
    allowed = ALLOWED_DIETS[diet]
    candidates = sorted(
        (f for f in foods if f.diet_type in allowed),
        key=lambda f: (prefer(f), protein_in(f, f.serving_g)),
        reverse=True,
    )
    picks: list[Suggestion] = []
    left = remaining_g
    for food in candidates:
        per_serving = protein_in(food, food.serving_g)
        if per_serving <= 0:
            continue
        servings = min(MAX_SERVINGS_PER_FOOD, math.ceil(left / per_serving))
        picks.append(Suggestion(food, servings, per_serving * servings))
        left -= per_serving * servings
        if left <= 0:
            break
    return picks
