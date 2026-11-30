"""add fridge_items

Revision ID: 7b1518208465
Revises: 2e818b47f9ce
Create Date: 2026-11-30 13:15:09.669723

"""

from collections.abc import Sequence

import sqlalchemy as sa
import sqlmodel  # noqa: F401

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "7b1518208465"
down_revision: str | Sequence[str] | None = "2e818b47f9ce"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "fridge_items",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("food_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["food_id"], ["foods.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["profiles.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "food_id"),
    )
    with op.batch_alter_table("fridge_items", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_fridge_items_user_id"), ["user_id"], unique=False)

    # Same as every other app table: block the public key from Supabase's REST API.
    if op.get_bind().dialect.name == "postgresql":
        op.execute("ALTER TABLE fridge_items ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table("fridge_items", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_fridge_items_user_id"))
    op.drop_table("fridge_items")
