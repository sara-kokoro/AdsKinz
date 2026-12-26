"""Paymento orders and new deposit networks.

Revision ID: 0028_paymento_orders
Revises: 0027_account_photo_url
"""

from alembic import op

revision = "0028_paymento_orders"
down_revision = "0027_account_photo_url"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        DO $$
        DECLARE c record;
        BEGIN
          FOR c IN SELECT conname FROM pg_constraint
                   WHERE conrelid = 'deposits'::regclass AND contype = 'c'
                     AND pg_get_constraintdef(oid) ILIKE '%network%'
          LOOP
            EXECUTE format('ALTER TABLE deposits DROP CONSTRAINT %I', c.conname);
          END LOOP;
        END $$;
        """
    )
    op.execute(
        "ALTER TABLE deposits ADD CONSTRAINT ck_deposits_network_valid CHECK "
        "(network IN ('ton','trc20','bnb','btc','usdc_eth','usdt_eth','usdt_sol'))"
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS paymento_orders (
          id UUID PRIMARY KEY,
          advertiser_id UUID NOT NULL REFERENCES advertisers(id) ON DELETE CASCADE,
          network VARCHAR(8) NOT NULL,
          amount_usd NUMERIC(12,2) NOT NULL,
          token VARCHAR(100) NOT NULL UNIQUE,
          status INTEGER NOT NULL DEFAULT 0,
          processed BOOLEAN NOT NULL DEFAULT false,
          callback_received_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_paymento_orders_advertiser "
        "ON paymento_orders (advertiser_id)"
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS paymento_orders")
