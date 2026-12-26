"""langue préférée du compte

Revision ID: 0030_account_language
Revises: 0029_eth_network
"""
import sqlalchemy as sa
from alembic import op

revision = "0030_account_language"
down_revision = "0029_eth_network"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("accounts", sa.Column("language", sa.String(2), nullable=True))


def downgrade() -> None:
    op.drop_column("accounts", "language")
