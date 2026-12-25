"""Canaux privés : détection par le bot et liens d'invitation annonceur."""

import sqlalchemy as sa
from alembic import op

revision = "0034_private_channels"
down_revision = "0033_new_pricing"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("channels", sa.Column("is_private", sa.Boolean(), nullable=False, server_default="false"))
    op.add_column("scheduled_posts", sa.Column("invite_link", sa.Text(), nullable=True))
    op.create_table(
        "detected_channels",
        sa.Column("chat_id", sa.BigInteger(), primary_key=True, autoincrement=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("username", sa.String(64), nullable=True),
        sa.Column("added_by_telegram_id", sa.BigInteger(), nullable=False, index=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("detected_channels")
    op.drop_column("scheduled_posts", "invite_link")
    op.drop_column("channels", "is_private")
