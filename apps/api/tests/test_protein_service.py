from decimal import Decimal

import pytest

from app.models import ProteinGoal
from app.services.protein import daily_target_g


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
