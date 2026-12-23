"""Photo de profil Telegram sur les comptes.

Revision ID: 0027_account_photo_url
Revises: 0026_withdrawal_min_flexible
Create Date: 2026-12-20
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0027_account_photo_url"
down_revision: str | Sequence[str] | None = "0026_withdrawal_min_flexible"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("accounts", sa.Column("photo_url", sa.String(length=1024), nullable=True))


def downgrade() -> None:
    op.drop_column("accounts", "photo_url")
