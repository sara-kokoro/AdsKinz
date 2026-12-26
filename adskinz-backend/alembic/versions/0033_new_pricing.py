"""nouveaux planchers CPM / CPC

Revision ID: 0033_new_pricing
Revises: 0032_min_200_subscribers
"""
from alembic import op

revision = "0033_new_pricing"
down_revision = "0032_min_200_subscribers"
branch_labels = None
depends_on = None


def _replace(name: str, condition: str) -> None:
    full = op.f(f"ck_campaigns_{name}")
    op.drop_constraint(full, "campaigns", type_="check")
    op.create_check_constraint(full, "campaigns", condition)


def upgrade() -> None:
    _replace("cpm_min", "cpm_bid >= 0.50")
    _replace("cpc_bid_range", "cpc_bid IS NULL OR (cpc_bid >= 0.010 AND cpc_bid <= 1.00)")


def downgrade() -> None:
    _replace("cpm_min", "cpm_bid >= 1.00")
    _replace("cpc_bid_range", "cpc_bid IS NULL OR (cpc_bid >= 0.01 AND cpc_bid <= 0.05)")
