"""Format de campagne « mixte »."""

from alembic import op

revision = "0037_mixed_format"
down_revision = "0036_momo_fees_currency"
branch_labels = None
depends_on = None


def _constraint(values: str) -> None:
    op.execute("ALTER TABLE campaigns DROP CONSTRAINT IF EXISTS ck_campaigns_format_valid")
    op.execute("ALTER TABLE campaigns DROP CONSTRAINT IF EXISTS format_valid")
    op.execute(f"ALTER TABLE campaigns ADD CONSTRAINT ck_campaigns_format_valid CHECK (format IN ({values}))")


def upgrade() -> None:
    _constraint("'native_post','interstitial','pop_interstitial','mixed'")


def downgrade() -> None:
    op.execute("UPDATE campaigns SET format = 'native_post' WHERE format = 'mixed'")
    _constraint("'native_post','interstitial','pop_interstitial'")
