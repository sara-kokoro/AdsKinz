"""Dépôts Mobile Money (MoneyFusion)."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0035_mobile_money"
down_revision = "0034_private_channels"
branch_labels = None
depends_on = None

OLD = "'ton','trc20','bnb','eth','btc','usdc_eth','usdt_eth','usdt_sol'"


def _constraint(values: str) -> None:
    op.execute("ALTER TABLE deposits DROP CONSTRAINT IF EXISTS ck_deposits_network_valid")
    op.execute("ALTER TABLE deposits DROP CONSTRAINT IF EXISTS network_valid")
    op.execute(f"ALTER TABLE deposits ADD CONSTRAINT ck_deposits_network_valid CHECK (network IN ({values}))")


def upgrade() -> None:
    _constraint(OLD + ",'momo'")
    op.create_table(
        "momo_orders",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("advertiser_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("advertisers.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("amount_fcfa", sa.Integer(), nullable=False),
        sa.Column("amount_usd", sa.Numeric(12, 2), nullable=False),
        sa.Column("country", sa.String(2), nullable=False),
        sa.Column("operator", sa.String(40), nullable=False),
        sa.Column("phone", sa.String(20), nullable=False),
        sa.Column("token", sa.String(100), nullable=False, unique=True),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("processed", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("momo_orders")
