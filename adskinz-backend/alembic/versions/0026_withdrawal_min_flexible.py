"""Retire le plancher de retrait figé à 50 $ dans la base.

- supprime la contrainte CHECK ``amount_min`` (amount_usd >= 50.00) sur
  ``withdrawals`` : le vrai minimum vit maintenant uniquement dans
  ``MIN_WITHDRAWAL`` (settings), validé côté API, pour pouvoir le changer
  sans nouvelle migration (ex. passage à 10 $) ;
- `withdrawals.network` existait déjà (colonne ajoutée avec un défaut "ton"
  dans une migration antérieure) : rien à faire dessus ici, seul le schéma
  de requête/réponse API l'exposait désormais aux deux valeurs ton/bnb.

Revision ID: 0026_withdrawal_min_flexible
Revises: 0025_unified_accounts
Create Date: 2026-12-14
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0026_withdrawal_min_flexible"
down_revision: str | Sequence[str] | None = "0025_unified_accounts"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("amount_min", "withdrawals", type_="check")


def downgrade() -> None:
    op.create_check_constraint("amount_min", "withdrawals", "amount_usd >= 50.00")
