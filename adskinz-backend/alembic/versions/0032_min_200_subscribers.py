"""minimum de 200 abonnés par chaîne

Revision ID: 0032_min_200_subscribers
Revises: 0031_house_ads
"""
from alembic import op

revision = "0032_min_200_subscribers"
down_revision = "0031_house_ads"
branch_labels = None
depends_on = None

NAME = "ck_channels_subscribers_min"


def upgrade() -> None:
    op.drop_constraint(op.f(NAME), "channels", type_="check")
    op.create_check_constraint(op.f(NAME), "channels", "subscriber_count >= 200")


def downgrade() -> None:
    op.drop_constraint(op.f(NAME), "channels", type_="check")
    op.create_check_constraint(op.f(NAME), "channels", "subscriber_count >= 500")
