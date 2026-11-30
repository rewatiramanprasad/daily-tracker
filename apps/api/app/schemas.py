import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models import DietType, Meal, PaymentMode, ProteinGoal


class ProfileOut(BaseModel):
    id: uuid.UUID
    email: str | None
    display_name: str | None
    weight_kg: Decimal | None
    protein_goal: ProteinGoal
    diet_type: DietType
    zodiac_sign: str | None
    currency: str


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=100)
    weight_kg: Decimal | None = Field(default=None, gt=20, lt=400)
    protein_goal: ProteinGoal | None = None
    diet_type: DietType | None = None
    zodiac_sign: str | None = Field(default=None, max_length=20)
    currency: str | None = Field(default=None, min_length=3, max_length=3)


class CategoryOut(BaseModel):
    id: uuid.UUID
    name: str
    icon: str | None
    children: list["CategoryOut"] = []


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    parent_id: uuid.UUID | None = None
    icon: str | None = Field(default=None, max_length=20)


class ExpenseCreate(BaseModel):
    category_id: uuid.UUID
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    spent_on: date
    payment_mode: PaymentMode = PaymentMode.upi
    note: str | None = Field(default=None, max_length=255)


class ExpenseOut(ExpenseCreate):
    id: uuid.UUID


class SubcategoryTotal(BaseModel):
    category_id: uuid.UUID
    name: str
    total: Decimal


class CategoryTotal(BaseModel):
    category_id: uuid.UUID
    name: str
    total: Decimal
    subcategories: list[SubcategoryTotal]


class MonthlySummary(BaseModel):
    year: int
    month: int
    total: Decimal
    by_category: list[CategoryTotal]


class MonthTotal(BaseModel):
    month: int
    total: Decimal


class YearlySummary(BaseModel):
    year: int
    total: Decimal
    by_month: list[MonthTotal]
    by_category: list[CategoryTotal]


class FoodOut(BaseModel):
    id: int
    name: str
    protein_per_100g: Decimal
    calories_per_100g: Decimal
    diet_type: DietType
    serving_g: int
    serving_label: str


class FoodLogCreate(BaseModel):
    food_id: int
    quantity_g: int = Field(gt=0, le=5000)
    meal: Meal
    logged_on: date


class FoodLogOut(FoodLogCreate):
    id: uuid.UUID
    food_name: str
    protein_g: Decimal


class SuggestionOut(BaseModel):
    food: FoodOut
    servings: int
    protein_g: Decimal
    in_fridge: bool = False


class ProteinDay(BaseModel):
    date: date
    target_g: int | None  # None until the user sets their weight
    consumed_g: Decimal
    remaining_g: Decimal | None
    logs: list[FoodLogOut]
    suggestions: list[SuggestionOut]


class CalendarDay(BaseModel):
    date: date
    protein_g: Decimal | None  # None = nothing logged that day (not the same as 0 g)
    protein_logs: int
    spent: Decimal | None  # None = no expenses that day (not the same as ₹0)
    expense_count: int


class CalendarMonth(BaseModel):
    year: int
    month: int
    protein_target_g: int | None  # today's target; None until weight is set
    days: list[CalendarDay]


class RecentFood(BaseModel):
    food: FoodOut
    quantity_g: int  # amount used the last time
    times_logged: int


class FavoriteIn(BaseModel):
    quantity_g: int = Field(gt=0, le=5000)


class FavoriteOut(BaseModel):
    food: FoodOut
    quantity_g: int


class BudgetIn(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)


class BudgetOut(BaseModel):
    category_id: uuid.UUID
    name: str
    amount: Decimal


class BudgetStatus(BaseModel):
    category_id: uuid.UUID
    name: str
    limit: Decimal
    spent: Decimal
    remaining: Decimal  # negative when over budget
    percent: int  # 0-100, capped
    status: str  # "ok" | "near" (80%+) | "over"
