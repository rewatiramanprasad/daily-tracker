import re
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models import DietType, Meal, PaymentMode, ProteinGoal
from app.services.outfit import ZodiacSign


class ProfileOut(BaseModel):
    id: uuid.UUID
    email: str | None
    display_name: str | None
    weight_kg: Decimal | None
    protein_goal: ProteinGoal
    diet_type: DietType
    zodiac_sign: ZodiacSign | None
    currency: str
    upi_id: str | None
    upi_mobile: str | None
    remind_water: bool
    remind_meals: bool


UPI_ID = re.compile(r"^[a-z0-9][a-z0-9._-]{1,99}@[a-z]{2,64}$")
MOBILE = re.compile(r"^[6-9]\d{9}$")


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=100)
    weight_kg: Decimal | None = Field(default=None, gt=20, lt=400)
    protein_goal: ProteinGoal | None = None
    diet_type: DietType | None = None
    zodiac_sign: ZodiacSign | None = None
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    upi_id: str | None = None  # "name@bank"; empty string clears it
    upi_mobile: str | None = None  # Indian mobile, any common format; empty clears it
    remind_water: bool | None = None
    remind_meals: bool | None = None

    @field_validator("upi_id")
    @classmethod
    def _upi_id(cls, v: str | None) -> str | None:
        v = (v or "").strip().lower()
        if not v:
            return None
        if not UPI_ID.match(v):
            raise ValueError("Enter a UPI ID like name@okaxis")
        return v

    @field_validator("upi_mobile")
    @classmethod
    def _mobile(cls, v: str | None) -> str | None:
        if not (v or "").strip():
            return None
        digits = re.sub(r"\D", "", v)
        if len(digits) == 12 and digits.startswith("91"):
            digits = digits[2:]  # +91 country code
        elif len(digits) == 11 and digits.startswith("0"):
            digits = digits[1:]  # trunk prefix
        if not MOBILE.match(digits):
            raise ValueError("Enter a 10-digit Indian mobile number")
        return digits


class CategoryOut(BaseModel):
    id: uuid.UUID
    name: str
    icon: str | None
    children: list["CategoryOut"] = []


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    parent_id: uuid.UUID | None = None
    icon: str | None = Field(default=None, max_length=20)


def clean_name(name: str) -> str:
    """'  rahul   SHARMA ' and 'Rahul Sharma' are the same person: trim and collapse spaces."""
    return " ".join(name.split())


class SplitIn(BaseModel):
    friend_name: str = Field(max_length=50)
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)

    @field_validator("friend_name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = clean_name(v)
        if not v:
            raise ValueError("Friend name is required")
        return v


class SplitOut(BaseModel):
    friend_id: uuid.UUID
    friend_name: str
    amount: Decimal
    paid: bool = False


class ExpenseBase(BaseModel):
    category_id: uuid.UUID
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    spent_on: date
    payment_mode: PaymentMode = PaymentMode.upi
    note: str | None = Field(default=None, max_length=255)


class ExpenseCreate(ExpenseBase):
    splits: list[SplitIn] = Field(default=[], max_length=20)

    @model_validator(mode="after")
    def _splits_fit(self) -> "ExpenseCreate":
        names = [s.friend_name.casefold() for s in self.splits]
        if len(names) != len(set(names)):
            raise ValueError("Each friend can appear only once")
        if sum((s.amount for s in self.splits), Decimal(0)) > self.amount:
            raise ValueError("Friends' shares add up to more than the expense")
        return self


class ExpenseOut(ExpenseBase):
    id: uuid.UUID
    payee: str | None = None
    splits: list[SplitOut] = []


# ---------- importing payments (GPay / bank exports) ----------

ImportRef = Annotated[str, Field(min_length=1, max_length=64)]
PayeeName = Annotated[str, Field(min_length=1, max_length=100)]


class SuggestItem(BaseModel):
    ref: ImportRef
    payee: PayeeName
    # With these, payments you already added another way are flagged as possible duplicates.
    amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    spent_on: date | None = None


class SuggestIn(BaseModel):
    items: list[SuggestItem] = Field(max_length=300)


class PossibleDuplicate(BaseModel):
    """An expense on the same day for the same amount, added by hand or from another file."""

    expense_id: uuid.UUID
    category: str  # "Travel › Metro"
    note: str | None
    payee: str | None  # set when it was imported


class Suggestion(BaseModel):
    ref: str
    category_id: uuid.UUID | None
    note: str | None
    source: Literal["remembered", "guess"] | None
    imported: bool  # this payment is already an expense
    duplicate: PossibleDuplicate | None = None


class ImportItem(ExpenseCreate):
    ref: ImportRef
    payee: PayeeName


class ImportIn(BaseModel):
    items: list[ImportItem] = Field(min_length=1, max_length=300)


class ImportOut(BaseModel):
    created: int
    skipped: int  # already imported


class FriendOut(BaseModel):
    id: uuid.UUID
    name: str


class FriendSummary(FriendOut):
    owes: Decimal  # every unpaid share, all time
    i_owe: Decimal = Decimal("0.00")  # what you owe them (connected friends only)
    linked: bool = False  # they joined and accepted your invite
    claim_pending: bool = False  # they said "I've paid" and you haven't confirmed yet


class StatementItem(BaseModel):
    split_id: uuid.UUID
    expense_id: uuid.UUID
    spent_on: date
    category: str  # "Food › Lunch"
    note: str | None
    total: Decimal  # what the user paid
    share: Decimal  # this friend's part
    paid: bool
    # they_owe: you paid; i_owe: a connected friend paid and this is your part.
    direction: Literal["they_owe", "i_owe"] = "they_owe"
    claimed: bool = False  # part of an "I've paid" waiting to be confirmed


class PayTo(BaseModel):
    name: str
    upi_id: str | None
    upi_mobile: str | None


class Claim(BaseModel):
    amount: Decimal
    utr: str | None
    by: Literal["me", "them"]  # who said they paid


class FriendStatement(BaseModel):
    friend: FriendOut
    items: list[StatementItem]
    total_share: Decimal  # still owed to you (unpaid items only)
    total_paid: Decimal
    i_owe: Decimal = Decimal("0.00")  # still owed by you (connected friends only)
    net: Decimal = Decimal("0.00")  # total_share - i_owe: positive means they owe you
    linked: bool = False
    pay_to: PayTo | None = None  # where to pay a connected friend back
    claim: Claim | None = None  # an "I've paid" waiting to be confirmed


class ClaimIn(BaseModel):
    # The UPI transaction / reference number from the payment app, as proof (optional).
    utr: str | None = Field(default=None, pattern=r"^[A-Za-z0-9]{6,30}$")


class ReceivedItem(BaseModel):
    ref: str = Field(min_length=1, max_length=64)
    payer: str = Field(min_length=1, max_length=100)
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    date: date


class ReceivedIn(BaseModel):
    items: list[ReceivedItem] = Field(max_length=300)


class ReceivedMatch(BaseModel):
    """Money received that pays back a friend: an "I've paid" claim, or what they owe."""

    ref: str
    friend_id: uuid.UUID
    friend_name: str
    amount: Decimal
    kind: Literal["claim", "owed"]
    up_to: date  # shares up to this day are what was paid


class InviteOut(BaseModel):
    token: str  # shown once; only its hash is stored
    expires_at: datetime


class InvitePreview(BaseModel):
    inviter_name: str
    friend_name: str  # what they call you
    you_owe: Decimal


class AcceptIn(BaseModel):
    # Use a friend you already track for the inviter, instead of adding a new one.
    friend_id: uuid.UUID | None = None


class PaidIn(BaseModel):
    paid: bool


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


class HabitIn(BaseModel):
    name: str = Field(max_length=40)
    emoji: str | None = Field(default=None, max_length=16)
    target: int = Field(default=1, ge=1, le=50)
    unit: str | None = Field(default=None, max_length=20)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = clean_name(v)
        if not v:
            raise ValueError("Name is required")
        return v


class HabitUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=40)
    emoji: str | None = Field(default=None, max_length=16)
    target: int | None = Field(default=None, ge=1, le=50)
    unit: str | None = Field(default=None, max_length=20)


class HabitOut(BaseModel):
    id: uuid.UUID
    name: str
    emoji: str | None
    target: int
    unit: str | None


class HabitDay(HabitOut):
    date: date
    count: int
    done: bool
    streak: int  # consecutive done days up to this date
    best_streak: int


class HabitCountIn(BaseModel):
    count: int = Field(ge=0, le=999)


class ColourOut(BaseModel):
    name: str
    hex: str


class OutfitOut(BaseModel):
    date: date
    sign: ZodiacSign | None
    weekday: str
    planet: str  # rules the weekday
    wear: ColourOut
    accent: ColourOut | None
    day_colours: list[ColourOut]
    sign_colours: list[ColourOut]
    planet_day: bool  # the sign's own planet rules today


class PushKeys(BaseModel):
    p256dh: str = Field(min_length=1, max_length=200)
    auth: str = Field(min_length=1, max_length=100)


class PushSubscriptionIn(BaseModel):
    """What the browser's PushManager.subscribe() returns (JSON form)."""

    endpoint: str = Field(max_length=1000, pattern=r"^https://")
    keys: PushKeys


class PushEndpoint(BaseModel):
    endpoint: str = Field(max_length=1000)


class PushKeyOut(BaseModel):
    public_key: str | None


class PushTestOut(BaseModel):
    sent: int


class ReminderRunOut(BaseModel):
    users: int
    sent: int
    removed: int
