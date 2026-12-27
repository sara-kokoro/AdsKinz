"""Blocs de l'éditeur riche, par créatif."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0039_creative_blocks"
down_revision = "0038_ad_format"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("campaign_creatives", sa.Column("blocks", postgresql.JSONB(none_as_null=True)))


def downgrade() -> None:
    op.drop_column("campaign_creatives", "blocks")
