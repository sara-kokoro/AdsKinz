# Patch AdsKinz — novembre 2026 (v2)

## Ce qui change

### Tarifs et sécurité
1. **Tarifs** (`app/config.py`) : commission plateforme 45 % (éditeur 55 %) ; CPM post 1,00 $ (défaut 1,10 $) ; CPM interstitiel 1,50 $ (défaut 2,00 $) ; plafond 10 $ ; CPC 0,01–0,05 $.
2. **Secrets retirés du code** : clés privées de wallets, tokens, mot de passe admin, clés API sont vides par défaut → variables d'environnement (voir `.env.example`).

### Campagnes (migration `0024_campaign_creatives`)
3. **Multi-créatifs** : 1 à 6 créatifs par campagne, rotation équitable, activation / désactivation / suppression, traductions par créatif, stats par créatif.
4. **Plus de modération** : une campagne est active dès sa création (0 $ de budget) et diffuse dès qu'elle est financée.
5. **Catégorie facultative** (vide = partout). **Formats** : `channel` et `interstitial` (« pop » retiré partout, y compris côté éditeur et SDK ; l'ancien nom reste accepté comme alias d'interstitial).

### Compte unifié et portefeuille unique (migration `0025_unified_accounts`)
6. **Table `accounts`** : identité (email + mot de passe, Telegram, ou les deux). Chaque compte possède un profil annonceur et un profil éditeur créés à la demande. Les comptes existants sont repris automatiquement ; ceux qui avaient le même email dans les deux tables sont fusionnés.
7. **Login Telegram** : `POST /auth/telegram` (signature du widget vérifiée), `POST /auth/link/telegram`, `POST /auth/link/email` + `/auth/link/email/verify`, `PATCH /auth/me` avec `active_mode` (switch de mode). Un nouveau compte Telegram répond `409 role_required` jusqu'au choix du rôle. Un Telegram déjà lié ailleurs est refusé (`telegram_already_linked`).
8. **Anciens jetons** (liés à un profil) toujours acceptés ; `role` devient facultatif à la connexion.
9. **Solde unique** : `GET /wallet`, `GET /wallet/ledger`. Solde déposé (non retirable) + solde gagné (retirable). Les dépenses (campagnes, Premium) prennent le déposé d'abord, puis les gains ; un reliquat de campagne revient proportionnellement (`funded_from_earned_usd`). Les commissions de parrainage vont dans les gains.
10. **Échange USDT → FCFA** : `POST /wallet/exchange` (1 USDT = 512 F, arrondi à l'inférieur) avec solde FCFA. **Désactivé** (`ENABLE_EXCHANGE=false`) tant que le retrait Mobile Money n'existe pas.
11. **Bitcoin** : réseau `btc` (adresses dérivées d'une clé publique, 2 confirmations, converti en USD au cours vu à la détection, minimum `BTC_MIN_DEPOSIT_USD`). **Désactivé** par défaut (`ENABLE_BTC_DEPOSITS=false`, `XPUB_BTC` vide).
12. Les emails de profil deviennent facultatifs (comptes Telegram) : l'admin et les notifications le tolèrent.

### Correctifs
13. La diffusion n'exige plus `Advertiser.balance_usd > 0` (budget de campagne isolé).
14. Le job `refresh_channel_subscribers` suspend une chaîne sous 500 abonnés au lieu de planter.
15. Interstitiels : le HTML est converti en texte brut avant d'être servi au SDK.
16. L'ancien code d'approbation de campagne traduit maintenant par créatif (la file est vide).

## Déploiement (dans cet ordre)
1. Définir toutes les variables d'environnement (voir `.env.example`), en particulier `TELEGRAM_LOGIN_BOT_TOKEN`.
2. **Régénérer les secrets** qui ont figuré dans l'ancien code (clés privées de wallets en priorité).
3. Sauvegarder la base, puis `alembic upgrade head` (applique `0024` puis `0025`).
4. Déclarer `adskinz.me` chez BotFather pour @adskinz2bot (`/setdomain`).
5. Déployer.

## Pas encore fait
- **MoneyFusion** (dépôt et retrait Mobile Money, liste pays/opérateurs) — reporté.
- Génération d'affiches IA (Premium) et endpoint de notifications : non prévus côté backend (les notifications sont dérivées côté frontend).
- Les dépôts BTC n'ont jamais été testés sur le réseau réel : essaye d'abord avec un petit montant. Le « sweep » BTC reste manuel.
- `tests/test_smoke.py` (ancienne API) est ignoré ; à réécrire. Les tests ajoutés (`test_wallet_math.py`, `test_telegram_widget.py`) n'ont pas besoin de base.
- Ce code n'a pas été exécuté sur une vraie base : tester `alembic upgrade head` sur une copie.
