"""Allow Ethereum deposits.

Revision ID: 0029_eth_network
Revises: 0028_paymento_orders
"""

from alembic import op

revision = "0029_eth_network"
down_revision = "0028_paymento_orders"
branch_labels = None
depends_on = None


def _set(values: str) -> None:
    op.execute("ALTER TABLE deposits DROP CONSTRAINT IF EXISTS ck_deposits_network_valid")
    op.execute(f"ALTER TABLE deposits ADD CONSTRAINT ck_deposits_network_valid CHECK (network IN ({values}))")


def upgrade() -> None:
    _set("'ton','trc20','bnb','eth','btc','usdc_eth','usdt_eth','usdt_sol'")


def downgrade() -> None:
    _set("'ton','trc20','bnb','btc','usdc_eth','usdt_eth','usdt_sol'")
