"""Historique, quotas et coût d'AdsKinz AI."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0040_ai_usages"
down_revision = "0039_creative_blocks"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ai_usages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("advertiser_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("advertisers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("period", sa.String(7), nullable=False),
        sa.Column("cost_usd", sa.Numeric(10, 6), nullable=False, server_default="0"),
        sa.Column("request", postgresql.JSONB, nullable=False),
        sa.Column("result", postgresql.JSONB),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_ai_usages_owner_period", "ai_usages", ["advertiser_id", "period"])


def downgrade() -> None:
    op.drop_table("ai_usages")
