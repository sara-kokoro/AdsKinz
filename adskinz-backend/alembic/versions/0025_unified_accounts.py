"""Compte unifié (identité + 2 profils), solde déposé / gagné, FCFA, Telegram, BTC.

- table ``accounts`` : email / mot de passe / Telegram / mode actif ;
- chaque annonceur et éditeur existant reçoit un compte ; ceux qui ont le même
  email sont fusionnés sur un seul compte ;
- ``advertisers.account_id`` et ``publishers.account_id`` (1 profil de chaque rôle par compte) ;
- email et mot de passe des profils deviennent facultatifs (comptes Telegram) ;
- ``publishers.fcfa_balance`` (solde FCFA issu de l'échange) ;
- ``campaigns.funded_from_earned_usd`` (remboursement proportionnel) ;
- ``ledger_entries.amount_fcfa`` ;
- réseau de dépôt ``btc`` autorisé.

Revision ID: 0025_unified_accounts
Revises: 0024_campaign_creatives
Create Date: 2026-11-29
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0025_unified_accounts"
down_revision: str | Sequence[str] | None = "0024_campaign_creatives"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Table des comptes ----------------------------------------------------
    op.create_table(
        "accounts",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("email", sa.String(length=320)),
        sa.Column("password_hash", sa.Text()),
        sa.Column("email_verified", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("email_verification_code", sa.String(length=8)),
        sa.Column("email_verification_expires_at", sa.DateTime(timezone=True)),
        sa.Column("pending_email", sa.String(length=320)),
        sa.Column("pending_password_hash", sa.Text()),
        sa.Column("telegram_id", sa.BigInteger()),
        sa.Column("telegram_username", sa.String(length=64)),
        sa.Column("display_name", sa.String(length=120)),
        sa.Column("country", sa.String(length=64)),
        sa.Column("active_mode", sa.String(length=16), server_default="advertiser", nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True)),
        sa.Column("last_login_ip_hash", sa.String(length=64)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "active_mode IN ('advertiser', 'publisher')", name=op.f("ck_accounts_active_mode_valid")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_accounts")),
        sa.UniqueConstraint("email", name=op.f("uq_accounts_email")),
        sa.UniqueConstraint("telegram_id", name=op.f("uq_accounts_telegram_id")),
    )

    # 2. Rattachement des profils ---------------------------------------------
    op.add_column("advertisers", sa.Column("account_id", sa.UUID(), nullable=True))
    op.add_column("publishers", sa.Column("account_id", sa.UUID(), nullable=True))

    # 3. Reprise des comptes existants ---------------------------------------
    # Un compte par email (annonceur prioritaire si le même email existe dans
    # les deux tables : fusion automatique).
    op.execute(
        """
        INSERT INTO accounts
            (id, email, password_hash, email_verified, email_verification_code,
             email_verification_expires_at, display_name, telegram_username, country,
             active_mode, last_login_at, last_login_ip_hash, created_at, updated_at)
        SELECT DISTINCT ON (email)
               gen_random_uuid(), email, password_hash, email_verified, email_verification_code,
               email_verification_expires_at, display_name, telegram_username, country,
               mode, last_login_at, last_login_ip_hash, created_at, now()
        FROM (
            SELECT email, password_hash, email_verified, email_verification_code,
                   email_verification_expires_at, display_name, telegram_username, country,
                   'advertiser' AS mode, last_login_at, last_login_ip_hash, created_at, 0 AS prio
            FROM advertisers
            UNION ALL
            SELECT email, password_hash, email_verified, email_verification_code,
                   email_verification_expires_at, display_name, telegram_username, country,
                   'publisher' AS mode, last_login_at, last_login_ip_hash, created_at, 1 AS prio
            FROM publishers
        ) AS both_roles
        ORDER BY email, prio
        """
    )
    op.execute("UPDATE advertisers a SET account_id = acc.id FROM accounts acc WHERE acc.email = a.email")
    op.execute("UPDATE publishers p SET account_id = acc.id FROM accounts acc WHERE acc.email = p.email")

    op.alter_column("advertisers", "account_id", nullable=False)
    op.alter_column("publishers", "account_id", nullable=False)
    op.create_foreign_key(
        op.f("fk_advertisers_account_id_accounts"),
        "advertisers", "accounts", ["account_id"], ["id"], ondelete="CASCADE",
    )
    op.create_foreign_key(
        op.f("fk_publishers_account_id_accounts"),
        "publishers", "accounts", ["account_id"], ["id"], ondelete="CASCADE",
    )
    op.create_unique_constraint(op.f("uq_advertisers_account_id"), "advertisers", ["account_id"])
    op.create_unique_constraint(op.f("uq_publishers_account_id"), "publishers", ["account_id"])

    # 4. Email / mot de passe des profils : facultatifs (comptes Telegram) -----
    op.alter_column("advertisers", "email", nullable=True)
    op.alter_column("advertisers", "password_hash", nullable=True)
    op.alter_column("publishers", "email", nullable=True)
    op.alter_column("publishers", "password_hash", nullable=True)

    # 5. Soldes ----------------------------------------------------------------
    op.add_column(
        "publishers",
        sa.Column("fcfa_balance", sa.BigInteger(), server_default=sa.text("0"), nullable=False),
    )
    op.create_check_constraint(
        op.f("ck_publishers_fcfa_non_negative"), "publishers", "fcfa_balance >= 0"
    )
    op.add_column(
        "campaigns",
        sa.Column(
            "funded_from_earned_usd", sa.Numeric(10, 2), server_default=sa.text("0"), nullable=False
        ),
    )
    op.add_column("ledger_entries", sa.Column("amount_fcfa", sa.BigInteger(), nullable=True))

    # 6. Réseau de dépôt BTC ---------------------------------------------------
    op.drop_constraint(op.f("ck_deposits_network_valid"), "deposits", type_="check")
    op.create_check_constraint(
        op.f("ck_deposits_network_valid"), "deposits", "network IN ('ton', 'trc20', 'bnb', 'btc')"
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_deposits_network_valid"), "deposits", type_="check")
    op.execute("DELETE FROM deposits WHERE network = 'btc'")
    op.create_check_constraint(
        op.f("ck_deposits_network_valid"), "deposits", "network IN ('ton', 'trc20', 'bnb')"
    )
    op.drop_column("ledger_entries", "amount_fcfa")
    op.drop_column("campaigns", "funded_from_earned_usd")
    op.drop_constraint(op.f("ck_publishers_fcfa_non_negative"), "publishers", type_="check")
    op.drop_column("publishers", "fcfa_balance")
    # Les comptes sans email (Telegram) ne peuvent pas revenir à un schéma NOT NULL.
    op.execute("DELETE FROM advertisers WHERE email IS NULL")
    op.execute("DELETE FROM publishers WHERE email IS NULL")
    op.alter_column("publishers", "password_hash", nullable=False)
    op.alter_column("publishers", "email", nullable=False)
    op.alter_column("advertisers", "password_hash", nullable=False)
    op.alter_column("advertisers", "email", nullable=False)
    op.drop_constraint(op.f("uq_publishers_account_id"), "publishers", type_="unique")
    op.drop_constraint(op.f("uq_advertisers_account_id"), "advertisers", type_="unique")
    op.drop_constraint(op.f("fk_publishers_account_id_accounts"), "publishers", type_="foreignkey")
    op.drop_constraint(op.f("fk_advertisers_account_id_accounts"), "advertisers", type_="foreignkey")
    op.drop_column("publishers", "account_id")
    op.drop_column("advertisers", "account_id")
    op.drop_table("accounts")
