"""seed foods; Supabase security (RLS, auth.users link, keepalive)

Revision ID: a1b2c3d4e5f6
Revises: 9064dc5942ca
Create Date: 2026-11-30

"""

from collections.abc import Sequence
from decimal import Decimal

import sqlalchemy as sa

from alembic import op
from app.seed import FOODS

revision: str = "a1b2c3d4e5f6"
down_revision: str | Sequence[str] | None = "9064dc5942ca"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

APP_TABLES = ["profiles", "categories", "expenses", "foods", "food_logs"]

foods = sa.table(
    "foods",
    sa.column("name", sa.String),
    sa.column("protein_per_100g", sa.Numeric),
    sa.column("calories_per_100g", sa.Numeric),
    sa.column("diet_type", sa.String),
    sa.column("serving_g", sa.Integer),
    sa.column("serving_label", sa.String),
)


def _is_postgres() -> bool:
    return op.get_bind().dialect.name == "postgresql"


def upgrade() -> None:
    op.bulk_insert(
        foods,
        [
            {
                "name": n,
                "protein_per_100g": Decimal(str(p)),
                "calories_per_100g": Decimal(str(k)),
                "diet_type": d,
                "serving_g": g,
                "serving_label": label,
            }
            for n, p, k, d, g, label in FOODS
        ],
    )

    if not _is_postgres():
        return

    # Deleting a user in Supabase Auth deletes all their data.
    op.execute(
        "ALTER TABLE profiles ADD CONSTRAINT profiles_id_auth_users_fkey "
        "FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE"
    )

    # FastAPI connects as the `postgres` role, which bypasses RLS. Enabling RLS
    # with no policies blocks the public anon key from reading app data through
    # Supabase's auto-generated REST API — a second safety layer.
    for table in APP_TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")

    # Read by the GitHub Actions keep-alive job with the anon key.
    op.execute("CREATE TABLE keepalive (id int PRIMARY KEY)")
    op.execute("INSERT INTO keepalive VALUES (1)")
    op.execute("ALTER TABLE keepalive ENABLE ROW LEVEL SECURITY")
    op.execute('CREATE POLICY "public read" ON keepalive FOR SELECT USING (true)')


def downgrade() -> None:
    if _is_postgres():
        op.execute("DROP TABLE IF EXISTS keepalive")
        for table in APP_TABLES:
            op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
        op.execute("ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_id_auth_users_fkey")
    op.execute(foods.delete())
