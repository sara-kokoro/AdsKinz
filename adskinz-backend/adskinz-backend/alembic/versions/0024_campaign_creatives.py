"""Campagnes multi-créatifs, catégorie facultative, sans modération.

- table campaign_creatives (max 6 par campagne, appliqué côté API) ;
- les créatifs existants sont recopiés depuis campaigns (1 par campagne) ;
- campaign_translations et tracking_links pointent vers un créatif ;
- campaigns.category (NULL = toutes les catégories) ;
- format « pop » retiré : les campagnes pop deviennent interstitial ;
- plus de modération : les campagnes en attente passent en actif ;
- planchers : CPM >= 1.00, CPC entre 0.01 et 0.05.

Revision ID: 0024_campaign_creatives
Revises: 0023_relay_deposits
Create Date: 2026-11-29
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0024_campaign_creatives"
down_revision: str | Sequence[str] | None = "0023_relay_deposits"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Créatifs ---------------------------------------------------------
    op.create_table(
        "campaign_creatives",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("campaign_id", sa.UUID(), nullable=False),
        sa.Column("position", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("title", sa.String(length=56)),
        sa.Column("brand_name", sa.String(length=40)),
        sa.Column("ad_text", sa.Text(), nullable=False),
        sa.Column("button_label", sa.String(length=40), nullable=False),
        sa.Column("destination_url", sa.Text(), nullable=False),
        sa.Column("image_url", sa.Text()),
        sa.Column("ai_generated", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("served_count", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("clicks", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column(
            "translations_generated", sa.Boolean(), server_default=sa.text("false"), nullable=False
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name=op.f("fk_campaign_creatives_campaign_id_campaigns"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_campaign_creatives")),
    )
    op.create_index(
        "ix_campaign_creatives_campaign", "campaign_creatives", ["campaign_id", "position"], unique=False
    )

    # Un créatif par campagne existante (copie du contenu actuel).
    op.execute(
        """
        INSERT INTO campaign_creatives
            (id, campaign_id, position, title, brand_name, ad_text, button_label,
             destination_url, image_url, ai_generated, is_active, served_count,
             clicks, translations_generated, created_at, updated_at)
        SELECT gen_random_uuid(), id, 0, title, brand_name, ad_text, button_label,
               destination_url, image_url, ai_generated, true, impressions,
               clicks, translations_generated, now(), now()
        FROM campaigns
        """
    )

    # 2. Traductions rattachées au créatif --------------------------------
    op.add_column("campaign_translations", sa.Column("creative_id", sa.UUID(), nullable=True))
    op.execute(
        """
        UPDATE campaign_translations t
        SET creative_id = c.id
        FROM campaign_creatives c
        WHERE c.campaign_id = t.campaign_id AND c.position = 0
        """
    )
    op.alter_column("campaign_translations", "creative_id", nullable=False)
    op.create_foreign_key(
        op.f("fk_campaign_translations_creative_id_campaign_creatives"),
        "campaign_translations",
        "campaign_creatives",
        ["creative_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.drop_constraint(
        op.f("uq_campaign_translations_campaign_lang"), "campaign_translations", type_="unique"
    )
    op.create_unique_constraint(
        op.f("uq_campaign_translations_creative_lang"),
        "campaign_translations",
        ["creative_id", "lang_code"],
    )

    # 3. Liens de tracking ------------------------------------------------
    op.add_column("tracking_links", sa.Column("creative_id", sa.UUID(), nullable=True))
    op.create_foreign_key(
        op.f("fk_tracking_links_creative_id_campaign_creatives"),
        "tracking_links",
        "campaign_creatives",
        ["creative_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # 4. Catégorie facultative --------------------------------------------
    op.add_column("campaigns", sa.Column("category", sa.String(length=32), nullable=True))

    # 5. Plus de modération, plus de format « pop » -----------------------
    op.execute("UPDATE campaigns SET format = 'interstitial' WHERE format = 'pop_interstitial'")
    op.execute("UPDATE campaigns SET status = 'active' WHERE status = 'pending_review'")
    op.alter_column("campaigns", "status", server_default="active")

    # 6. Nouveaux planchers de prix ---------------------------------------
    op.drop_constraint(op.f("ck_campaigns_cpm_min"), "campaigns", type_="check")
    op.create_check_constraint(op.f("ck_campaigns_cpm_min"), "campaigns", "cpm_bid >= 1.00")
    op.drop_constraint(op.f("ck_campaigns_cpc_bid_range"), "campaigns", type_="check")
    op.create_check_constraint(
        op.f("ck_campaigns_cpc_bid_range"),
        "campaigns",
        "cpc_bid IS NULL OR (cpc_bid >= 0.01 AND cpc_bid <= 0.05)",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_campaigns_cpc_bid_range"), "campaigns", type_="check")
    op.create_check_constraint(
        op.f("ck_campaigns_cpc_bid_range"),
        "campaigns",
        "cpc_bid IS NULL OR (cpc_bid >= 0.01 AND cpc_bid <= 0.03)",
    )
    op.drop_constraint(op.f("ck_campaigns_cpm_min"), "campaigns", type_="check")
    op.create_check_constraint(op.f("ck_campaigns_cpm_min"), "campaigns", "cpm_bid >= 1.70")
    op.alter_column("campaigns", "status", server_default="pending_review")
    op.drop_column("campaigns", "category")
    op.drop_constraint(
        op.f("fk_tracking_links_creative_id_campaign_creatives"), "tracking_links", type_="foreignkey"
    )
    op.drop_column("tracking_links", "creative_id")
    op.drop_constraint(
        op.f("uq_campaign_translations_creative_lang"), "campaign_translations", type_="unique"
    )
    # Garde un seul jeu de traductions par (campagne, langue) avant de remettre l'ancienne contrainte.
    op.execute(
        """
        DELETE FROM campaign_translations t
        USING campaign_creatives c
        WHERE t.creative_id = c.id AND c.position <> 0
        """
    )
    op.create_unique_constraint(
        op.f("uq_campaign_translations_campaign_lang"),
        "campaign_translations",
        ["campaign_id", "lang_code"],
    )
    op.drop_constraint(
        op.f("fk_campaign_translations_creative_id_campaign_creatives"),
        "campaign_translations",
        type_="foreignkey",
    )
    op.drop_column("campaign_translations", "creative_id")
    op.drop_index("ix_campaign_creatives_campaign", table_name="campaign_creatives")
    op.drop_table("campaign_creatives")
