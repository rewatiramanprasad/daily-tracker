from decimal import Decimal

from app.models import ProteinGoal

GRAMS_PER_KG: dict[ProteinGoal, Decimal] = {
    ProteinGoal.maintenance: Decimal("0.8"),
    ProteinGoal.standard: Decimal("1.0"),
    ProteinGoal.active: Decimal("1.2"),
    ProteinGoal.muscle_gain: Decimal("1.6"),
}


def daily_target_g(weight_kg: Decimal, goal: ProteinGoal) -> int:
    return round(weight_kg * GRAMS_PER_KG[goal])
