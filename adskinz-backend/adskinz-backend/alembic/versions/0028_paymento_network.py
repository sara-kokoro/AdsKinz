"""Allow the 'paymento' deposit network."""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0028_paymento_network"
down_revision: str | Sequence[str] | None = "0027_account_photo_url"
branch_labels = None
depends_on = None


def _set(values: str) -> None:
    op.execute("ALTER TABLE deposits DROP CONSTRAINT IF EXISTS ck_deposits_network_valid")
    op.execute(f"ALTER TABLE deposits ADD CONSTRAINT ck_deposits_network_valid CHECK (network IN ({values}))")


def upgrade() -> None:
    _set("'ton', 'trc20', 'bnb', 'btc', 'paymento'")


def downgrade() -> None:
    _set("'ton', 'trc20', 'bnb', 'btc'")
