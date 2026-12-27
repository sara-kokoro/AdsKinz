"""Format de publication et couleur du bouton par créatif."""

import sqlalchemy as sa
from alembic import op

revision = "0038_ad_format"
down_revision = "0037_mixed_format"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "campaign_creatives",
        sa.Column("ad_format", sa.String(10), nullable=False, server_default="classic"),
    )
    op.add_column(
        "campaign_creatives",
        sa.Column("button_color", sa.String(5), nullable=False, server_default="blue"),
    )


def downgrade() -> None:
    op.drop_column("campaign_creatives", "button_color")
    op.drop_column("campaign_creatives", "ad_format")
