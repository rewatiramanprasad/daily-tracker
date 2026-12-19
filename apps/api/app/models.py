import uuid
from datetime import UTC, date, datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import DateTime, Numeric, String, UniqueConstraint, false
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(UTC)


class DietType(StrEnum):
    vegan = "vegan"
    veg = "veg"
    eggetarian = "eggetarian"
    nonveg = "nonveg"


class ProteinGoal(StrEnum):
    maintenance = "maintenance"  # 0.8 g/kg
    standard = "standard"  # 1.0 g/kg
    active = "active"  # 1.2 g/kg
    muscle_gain = "muscle_gain"  # 1.6 g/kg


class Meal(StrEnum):
    breakfast = "breakfast"
    lunch = "lunch"
    dinner = "dinner"
    snack = "snack"


class PaymentMode(StrEnum):
    upi = "upi"
    cash = "cash"
    card = "card"
    netbanking = "netbanking"
    other = "other"


class Profile(SQLModel, table=True):
    __tablename__ = "profiles"

    # Same UUID as the Supabase auth user (auth.users.id)
    id: uuid.UUID = Field(primary_key=True)
    email: str | None = Field(default=None, max_length=255)
    display_name: str | None = Field(default=None, max_length=100)
    weight_kg: Decimal | None = Field(default=None, sa_type=Numeric(5, 1))
    protein_goal: ProteinGoal = Field(default=ProteinGoal.standard, sa_type=String(20))
    diet_type: DietType = Field(default=DietType.veg, sa_type=String(20))
    zodiac_sign: str | None = Field(default=None, max_length=20)
    currency: str = Field(default="INR", max_length=3)
    # Where friends pay the user back (shown in split statements).
    upi_id: str | None = Field(default=None, max_length=100)
    upi_mobile: str | None = Field(default=None, max_length=10)
    # Daily push reminders (off until the user switches them on).
    remind_water: bool = Field(default=False, sa_column_kwargs={"server_default": false()})
    remind_meals: bool = Field(default=False, sa_column_kwargs={"server_default": false()})
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class Category(SQLModel, table=True):
    __tablename__ = "categories"
    __table_args__ = (UniqueConstraint("user_id", "parent_id", "name"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="profiles.id", index=True, ondelete="CASCADE")
    # NULL = top-level category (Food); set = subcategory (Food → Lunch)
    parent_id: uuid.UUID | None = Field(
        default=None, foreign_key="categories.id", ondelete="CASCADE"
    )
    name: str = Field(max_length=50)
    icon: str | None = Field(default=None, max_length=20)


class Expense(SQLModel, table=True):
    __tablename__ = "expenses"
    # One expense per imported payment, so uploading the same file twice adds nothing.
    __table_args__ = (UniqueConstraint("user_id", "import_ref", name="uq_expenses_import_ref"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="profiles.id", index=True, ondelete="CASCADE")
    category_id: uuid.UUID = Field(foreign_key="categories.id", ondelete="RESTRICT")
    amount: Decimal = Field(sa_type=Numeric(12, 2))
    spent_on: date = Field(index=True)
    payment_mode: PaymentMode = Field(default=PaymentMode.upi, sa_type=String(20))
    note: str | None = Field(default=None, max_length=255)
    # Set for payments imported from GPay / a bank export.
    payee: str | None = Field(default=None, max_length=100)
    import_ref: str | None = Field(default=None, max_length=64)
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class PayeeMemory(SQLModel, table=True):
    """What the user last chose for a payee, suggested next time they import a payment to it."""

    __tablename__ = "payee_memory"
    __table_args__ = (UniqueConstraint("user_id", "payee_key"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="profiles.id", index=True, ondelete="CASCADE")
    payee_key: str = Field(max_length=100)
    category_id: uuid.UUID = Field(foreign_key="categories.id", ondelete="CASCADE")
    note: str | None = Field(default=None, max_length=255)
    updated_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class Food(SQLModel, table=True):
    """Global food catalogue (not per user). Values per 100 g."""

    __tablename__ = "foods"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(max_length=100, unique=True)
    protein_per_100g: Decimal = Field(sa_type=Numeric(5, 1))
    calories_per_100g: Decimal = Field(sa_type=Numeric(6, 1))
    diet_type: DietType = Field(sa_type=String(20))
    serving_g: int
    serving_label: str = Field(max_length=50)


class FoodLog(SQLModel, table=True):
    __tablename__ = "food_logs"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="profiles.id", index=True, ondelete="CASCADE")
    food_id: int = Field(foreign_key="foods.id")
    quantity_g: int
    meal: Meal = Field(sa_type=String(20))
    logged_on: date = Field(index=True)
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class FavoriteFood(SQLModel, table=True):
    """A food the user pinned for one-tap logging, with their usual amount."""

    __tablename__ = "favorite_foods"
    __table_args__ = (UniqueConstraint("user_id", "food_id"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="profiles.id", index=True, ondelete="CASCADE")
    food_id: int = Field(foreign_key="foods.id", ondelete="CASCADE")
    quantity_g: int
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class FridgeItem(SQLModel, table=True):
    """A food the user has at home, so the app suggests using it first."""

    __tablename__ = "fridge_items"
    __table_args__ = (UniqueConstraint("user_id", "food_id"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="profiles.id", index=True, ondelete="CASCADE")
    food_id: int = Field(foreign_key="foods.id", ondelete="CASCADE")
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class Friend(SQLModel, table=True):
    """Someone the user splits expenses with. Names are reused, so they stay consistent."""

    __tablename__ = "friends"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="profiles.id", index=True, ondelete="CASCADE")
    name: str = Field(max_length=50)
    # Their own account, once they accept an invite; then both sides see shared splits.
    linked_user_id: uuid.UUID | None = Field(
        default=None, foreign_key="profiles.id", index=True, ondelete="SET NULL"
    )
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class FriendInvite(SQLModel, table=True):
    """A one-time link that connects a friend's name to the account of whoever accepts it.
    Only a SHA-256 hash of the token is stored, so a database leak can't be used to accept."""

    __tablename__ = "friend_invites"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    friend_id: uuid.UUID = Field(foreign_key="friends.id", index=True, ondelete="CASCADE")
    token_hash: str = Field(max_length=64, unique=True)
    expires_at: datetime = Field(sa_type=DateTime(timezone=True))
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class ExpenseSplit(SQLModel, table=True):
    """The part of an expense a friend owes the user."""

    __tablename__ = "expense_splits"
    __table_args__ = (UniqueConstraint("expense_id", "friend_id"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    expense_id: uuid.UUID = Field(foreign_key="expenses.id", index=True, ondelete="CASCADE")
    friend_id: uuid.UUID = Field(foreign_key="friends.id", index=True, ondelete="CASCADE")
    amount: Decimal = Field(sa_type=Numeric(12, 2))
    paid_at: datetime | None = Field(default=None, sa_type=DateTime(timezone=True))  # None = owed
    # The friend said "I've paid" (waiting for whoever was paid to confirm), with a UPI ref.
    claimed_at: datetime | None = Field(default=None, sa_type=DateTime(timezone=True))
    claim_utr: str | None = Field(default=None, max_length=30)


class Habit(SQLModel, table=True):
    """Something the user wants to do every day, e.g. 8 glasses of water or a gym session."""

    __tablename__ = "habits"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="profiles.id", index=True, ondelete="CASCADE")
    name: str = Field(max_length=40)
    emoji: str | None = Field(default=None, max_length=16)
    target: int = 1  # per day; the day counts for the streak once count >= target
    unit: str | None = Field(default=None, max_length=20)  # "glasses", "pages"…
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class HabitLog(SQLModel, table=True):
    """How much of a habit was done on one day. No row = nothing done."""

    __tablename__ = "habit_logs"
    __table_args__ = (UniqueConstraint("habit_id", "day"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    habit_id: uuid.UUID = Field(foreign_key="habits.id", index=True, ondelete="CASCADE")
    day: date
    count: int


class Budget(SQLModel, table=True):
    """Monthly spending limit for a top-level category. Repeats every month."""

    __tablename__ = "budgets"
    __table_args__ = (UniqueConstraint("user_id", "category_id"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="profiles.id", index=True, ondelete="CASCADE")
    category_id: uuid.UUID = Field(foreign_key="categories.id", ondelete="CASCADE")
    amount: Decimal = Field(sa_type=Numeric(12, 2))
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class PushSubscription(SQLModel, table=True):
    """One browser/phone that agreed to receive notifications for a user."""

    __tablename__ = "push_subscriptions"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    user_id: uuid.UUID = Field(foreign_key="profiles.id", index=True, ondelete="CASCADE")
    endpoint: str = Field(max_length=1000, unique=True)
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))
