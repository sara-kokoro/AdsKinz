"""Mobile Money : frais et devise locale."""

import sqlalchemy as sa
from alembic import op

revision = "0036_momo_fees_currency"
down_revision = "0035_mobile_money"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("momo_orders", sa.Column("total_fcfa", sa.Integer(), nullable=True))
    op.add_column("momo_orders", sa.Column("currency", sa.String(3), nullable=False, server_default="XOF"))
    op.add_column("momo_orders", sa.Column("local_total", sa.Integer(), nullable=True))


def downgrade() -> None:
    for name in ("local_total", "currency", "total_fcfa"):
        op.drop_column("momo_orders", name)
