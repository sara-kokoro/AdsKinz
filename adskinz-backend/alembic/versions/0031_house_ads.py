"""pubs maison

Revision ID: 0031_house_ads
Revises: 0030_account_language
"""
import sqlalchemy as sa
from alembic import op

revision = "0031_house_ads"
down_revision = "0030_account_language"
branch_labels = None
depends_on = None


def _base():
    return (
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def upgrade() -> None:
    op.create_table(
        "house_ads", *_base(),
        sa.Column("title", sa.String(80), nullable=False),
        sa.Column("text_fr", sa.Text(), nullable=False),
        sa.Column("text_en", sa.Text(), nullable=False),
        sa.Column("image_url", sa.String(1024)),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True)),
    )
    op.create_table(
        "house_posts", *_base(),
        sa.Column("house_ad_id", sa.Uuid(), sa.ForeignKey("house_ads.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("channel_id", sa.Uuid(), sa.ForeignKey("channels.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("chat_id", sa.BigInteger(), nullable=False),
        sa.Column("message_id", sa.BigInteger()),
        sa.Column("posted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deleted", sa.Boolean(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("house_posts")
    op.drop_table("house_ads")
