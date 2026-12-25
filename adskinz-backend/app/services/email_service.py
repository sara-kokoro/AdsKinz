"""Transactional email via the Resend API.

Every send is best-effort: a Resend outage must never break a request or abort
a background job, so failures are logged and swallowed.

Each email goes out as multipart (plain text + HTML), dark theme, in French.
"""

from __future__ import annotations

import asyncio
import logging
from contextvars import ContextVar
from datetime import datetime, timezone
from functools import wraps
from html import escape
from typing import Any, Literal
from uuid import uuid4

import resend

from app.config import settings
from app.core.language import request_language

logger = logging.getLogger(__name__)

# --------------------------------------------------------------------------- #
# Charte email : thème sombre, lisible dans Gmail, Outlook et Apple Mail.
# Images hébergées uniquement (Gmail bloque les SVG et les data: URI).
# --------------------------------------------------------------------------- #
_BG, _CARD, _SOFT, _LINE = "#121212", "#202124", "#2a2b2f", "#3c3e43"
_TEXT, _MUTED = "#ffffff", "#c3c7cf"
_BRAND = "#4c9aff"
_FONT = "'Inter','Helvetica Neue',Helvetica,Arial,sans-serif"
_MONO = "'JetBrains Mono',Consolas,'Courier New',monospace"
_SUPPORT_URL = "https://t.me/kingcey"
_LOGO_URL = f"{settings.PUBLIC_BASE_URL.rstrip('/')}/logo-192.png"

IconKind = Literal["lock", "check", "warning", "alert"]

# (libellé, couleur du texte, fond) de la pastille de statut
_BADGES: dict[IconKind, tuple[str, str, str]] = {
    "lock": ("Sécurité", "#1d4ed8", "#e8f0fe"),
    "check": ("Confirmation", "#067647", "#e7f6ee"),
    "warning": ("À surveiller", "#93590a", "#fdf3dd"),
    "alert": ("Action requise", "#b42318", "#fdecea"),
}


_lang: ContextVar[str] = ContextVar("email_lang", default="fr")
_name: ContextVar[str | None] = ContextVar("email_name", default=None)


def _(fr: str, en: str) -> str:
    return en if _lang.get() == "en" else fr


async def _recipient(email: str) -> tuple[str | None, str | None]:
    """(nom, langue) du compte destinataire ; jamais bloquant."""
    try:
        from sqlalchemy import func, or_, select

        from app.database import SessionLocal
        from app.models.accounts import UserAccount

        address = email.lower()
        async with SessionLocal() as session:
            row = (await session.execute(
                select(UserAccount.display_name, UserAccount.language)
                .where(or_(func.lower(UserAccount.email) == address,
                           func.lower(UserAccount.pending_email) == address))
                .limit(1)
            )).first()
        return (row[0], row[1]) if row else (None, None)
    except Exception as exc:
        logger.warning("email.recipient_lookup_failed error=%s", exc)
        return None, None


def _localized(send):
    """Exécute le modèle dans la langue et avec le nom du destinataire."""

    @wraps(send)
    async def wrapper(to: str | None, *args: Any, **kwargs: Any) -> bool:
        if not to:
            return False
        name, lang = await _recipient(to)
        # L'en-tête de la requête ne sert que de repli pour un compte sans langue.
        tokens = _name.set(name), _lang.set(lang or request_language.get() or "fr")
        try:
            return await send(to, *args, **kwargs)
        finally:
            _name.reset(tokens[0])
            _lang.reset(tokens[1])

    return wrapper


def _render(title: str, intro: str, rows: dict[str, Any] | None, outro: str | None) -> str:
    """Version texte brut."""
    greeting = _("Bonjour", "Hello") + (f" {_name.get()}" if _name.get() else "")
    lines = [f"{greeting},", "", title, "", intro, ""]
    if rows:
        lines.extend(f"  {key}: {value}" for key, value in rows.items())
        lines.append("")
    if outro:
        lines.extend([outro, ""])
    lines.extend([_("L'équipe AdsKinz", "The AdsKinz team"), settings.PUBLIC_BASE_URL, f"Support : {_SUPPORT_URL}"])
    return "\n".join(lines)


def _safe(value: Any) -> str:
    return escape(str(value)).replace("\n", "<br>")


def _rows_html(rows: dict[str, Any]) -> str:
    cells = "".join(
        f'<tr><td style="padding:12px 16px;border-bottom:1px solid {_LINE};font-size:13px;'
        f'color:{_MUTED};vertical-align:top;">{_safe(k)}</td>'
        f'<td align="right" style="padding:12px 16px;border-bottom:1px solid {_LINE};'
        f'font-size:13px;font-weight:600;color:{_TEXT};word-break:break-word;">{_safe(v)}</td></tr>'
        for k, v in rows.items()
    )
    return (
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        f'style="margin:0 0 24px;background:{_SOFT};border:1px solid {_LINE};'
        f'border-radius:10px;font-family:{_FONT};">{cells}</table>'
    )


def _render_html(
    *,
    title: str,
    intro: str,
    rows: dict[str, Any] | None = None,
    outro: str | None = None,
    code: str | None = None,
    icon: IconKind = "lock",
    preheader: str = "",
    button: str | None = "Ouvrir AdsKinz",
) -> str:
    base = settings.PUBLIC_BASE_URL.rstrip("/")
    greeting = _("Bonjour", "Hello") + (f" {_safe(_name.get())}" if _name.get() else "") + ","
    button = button and _("Ouvrir AdsKinz", "Open AdsKinz")
    p = f"margin:0 0 22px;font-family:{_FONT};font-size:16px;line-height:1.65;color:{_TEXT};"
    small = f"margin:0 0 16px;font-family:{_FONT};font-size:13px;line-height:1.6;color:{_MUTED};"
    link = f"color:{_BRAND};text-decoration:none;"

    def logo(size: int) -> str:
        return (
            f'<img src="{_LOGO_URL}" width="{size}" height="{size}" alt="AdsKinz" '
            f'style="display:inline-block;border:0;background:#ffffff;border-radius:50%;'
            f'padding:6px;color:#111111;">'
        )

    label = {"lock": _("Sécurité", "Security"), "check": _("Confirmation", "Confirmation"),
             "warning": _("À surveiller", "Heads up"), "alert": _("Action requise", "Action required")}[icon]
    body = (
        f'<p style="margin:0 0 12px;font-family:{_FONT};font-size:12px;font-weight:700;'
        f'letter-spacing:1px;text-transform:uppercase;color:{_BRAND};">{label}</p>'
        f'<h1 style="margin:0 0 26px;font-family:{_FONT};font-size:30px;line-height:1.25;'
        f'color:{_TEXT};">{_safe(title)}</h1>'
        f'<p style="{p}">{_safe(intro)}</p>'
    )
    if code:
        body += (
            f'<div style="margin:0 0 24px;padding:20px;background:{_SOFT};border-radius:10px;'
            f'font-family:{_MONO};font-size:34px;font-weight:700;letter-spacing:8px;'
            f'color:{_TEXT};">{_safe(code)}</div>'
        )
    elif rows:
        body += f'<div style="text-align:left;">{_rows_html(rows)}</div>'
    if outro:
        body += f'<p style="{p}">{_safe(outro)}</p>'
    if button and not code:
        body += (
            f'<p style="margin:6px 0 26px;"><a href="{base}" style="display:inline-block;'
            f'padding:14px 30px;border-radius:99px;background:#1d74e8;color:#ffffff;'
            f'font-family:{_FONT};font-size:15px;font-weight:700;text-decoration:none;">{button}</a></p>'
        )

    links = f' &nbsp;|&nbsp; '.join(
        f'<a href="{url}" style="{link}">{name}</a>'
        for name, url in (
            (_("Aide et contact", "Help and contact"), _SUPPORT_URL),
            (_("Confidentialité", "Privacy"), f"{base}/legal/privacy"),
            (_("Conditions", "Terms"), f"{base}/legal/terms"),
        )
    )
    year = datetime.now(timezone.utc).year
    reference = uuid4().hex[:16].upper()

    return f"""<!doctype html>
<html lang="{_lang.get()}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>{_safe(title)}</title>
</head>
<body style="margin:0;padding:0;background:{_BG};">
<div style="display:none;max-height:0;overflow:hidden;">{_safe(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="{_BG}">
<tr><td align="center" style="padding:16px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="{_CARD}" style="max-width:560px;">
<tr><td align="center" style="padding:14px;background:#141414;font-family:{_FONT};font-size:14px;color:#8b8f97;">{greeting}</td></tr>
<tr><td align="center" style="padding:30px 26px 0;">{logo(76)}</td></tr>
<tr><td align="center" style="padding:30px 26px 6px;">{body}</td></tr>
<tr><td align="center" style="padding:10px 26px 24px;">{logo(52)}</td></tr>
<tr><td style="padding:0 26px;"><div style="border-top:1px solid {_LINE};"></div></td></tr>
<tr><td align="center" style="padding:26px 26px 22px;font-family:{_FONT};font-size:13px;color:{_MUTED};">{links}</td></tr>
<tr><td style="padding:0 26px 26px;">
<p style="{small}">{_("AdsKinz ne vous demandera jamais votre mot de passe ni vos codes de vérification. Vérifiez toujours que les liens mènent bien vers adskinz.me.", "AdsKinz will never ask for your password or verification codes. Always check that links lead to adskinz.me.")}</p>
<p style="{small}">{_("Merci de ne pas répondre à cet email. Pour nous contacter, écrivez au", "Please do not reply to this email. To reach us, contact")} <a href="{_SUPPORT_URL}" style="{link}">{_("support sur Telegram", "support on Telegram")}</a>.</p>
<p style="{small}">{_("Vous recevez cet email car cette adresse est liée à un compte AdsKinz.", "You are receiving this email because this address is linked to an AdsKinz account.")}</p>
<p style="{small}">Copyright © {year} AdsKinz. {_("Tous droits réservés.", "All rights reserved.")}</p>
<p style="{small}margin-bottom:0;font-size:11px;">Ref. {reference}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>"""


def _send_blocking(to: str, subject: str, text: str, html: str | None) -> str:
    resend.api_key = settings.RESEND_API_KEY
    params: resend.Emails.SendParams = {
        "from": settings.EMAIL_FROM,
        "to": [to],
        "subject": subject,
        "text": text,
    }
    if html:
        params["html"] = html
    result = resend.Emails.send(params)
    return result["id"]


async def send_email(to: str | None, subject: str, body: str, html: str | None = None) -> bool:
    """Send one email (plain text, optionally with an HTML part). Returns
    whether Resend accepted it."""
    if not to:
        return False
    if not settings.ENABLE_EMAIL or not settings.RESEND_API_KEY:
        logger.info("email.skipped to=%s subject=%s (email disabled)", to, subject)
        return False
    try:
        email_id = await asyncio.to_thread(_send_blocking, to, subject, body, html)
        logger.info("email.sent to=%s subject=%s id=%s", to, subject, email_id)
        return True
    except resend.exceptions.ResendError as exc:
        logger.warning(
            "email.failed to=%s subject=%s code=%s error=%s",
            to, subject, getattr(exc, "code", "unknown"), exc,
        )
        return False
    except Exception as exc:  # network errors, timeouts, etc. — never break the caller
        logger.warning("email.failed to=%s subject=%s error=%s", to, subject, exc)
        return False


# --------------------------------------------------------------------------- #
# Templates
# --------------------------------------------------------------------------- #
async def _notify(
    to: str,
    subject: str,
    title: str,
    intro: str,
    *,
    icon: IconKind,
    rows: dict[str, Any] | None = None,
    outro: str | None = None,
    preheader: str = "",
) -> bool:
    return await send_email(
        to,
        _("AdsKinz : ", "AdsKinz: ") + subject,
        _render(title, intro, rows, outro),
        _render_html(title=title, intro=intro, rows=rows, outro=outro, icon=icon,
                     preheader=preheader),
    )


@_localized
async def send_low_balance_alert(to: str, *, balance: Any, active_budget: Any, threshold: Any) -> bool:
    return await _notify(
        to, _("votre solde est bientôt épuisé", "your balance is running low"), _("Votre solde est faible", "Your balance is low"),
        _("Votre solde restant est passé sous les 10 % du budget engagé sur vos campagnes actives.", "Your remaining balance has fallen below 10% of the budget committed to your active campaigns."),
        icon="warning",
        rows={_("Solde actuel", "Current balance"): f"${balance}", _("Budget actif engagé", "Committed active budget"): f"${active_budget}",
              _("Seuil d'alerte", "Alert threshold"): f"${threshold}"},
        outro=_("Rechargez votre compte pour éviter la mise en pause automatique de vos campagnes.", "Top up your balance to avoid your campaigns being paused automatically."),
        preheader=_(f"Solde actuel : ${balance}", f"Current balance: ${balance}"),
    )


@_localized
async def send_campaign_approved(to: str, *, campaign_name: str) -> bool:
    return await _notify(
        to, _("campagne approuvée", "campaign approved"), _("Votre campagne est approuvée", "Your campaign is approved"),
        _(f"Votre campagne « {campaign_name} » a été validée par la modération.", f'Your campaign "{campaign_name}" passed moderation.'),
        icon="check",
        outro=_("Les traductions sont prêtes et la diffusion va démarrer sous peu.", "Translations are ready and delivery will start shortly."),
        preheader=_(f"« {campaign_name} » est validée", f'"{campaign_name}" is approved'),
    )


@_localized
async def send_campaign_rejected(to: str, *, campaign_name: str, reason: str) -> bool:
    return await _notify(
        to, _("campagne refusée", "campaign rejected"), _("Votre campagne n'a pas été validée", "Your campaign was not approved"),
        _(f"Votre campagne « {campaign_name} » n'a pas passé la modération.", f'Your campaign "{campaign_name}" did not pass moderation.'),
        icon="alert", rows={_("Motif", "Reason"): reason},
        outro=_("Vous pouvez la modifier puis la soumettre à nouveau.", "You can edit it and submit it again."),
        preheader=_(f"« {campaign_name} » doit être modifiée", f'"{campaign_name}" needs changes'),
    )


@_localized
async def send_campaign_paused_balance(to: str, *, campaign_name: str) -> bool:
    return await _notify(
        to, _("campagne en pause", "campaign paused"), _("Campagne mise en pause : solde insuffisant", "Campaign paused: insufficient balance"),
        _(f"Votre campagne « {campaign_name} » est en pause car votre solde ne couvre plus son budget actif.", f'Your campaign "{campaign_name}" is paused because your balance no longer covers its active budget.'),
        icon="warning",
        outro=_("Elle reprendra automatiquement dès que vous aurez rechargé votre solde.", "It will resume automatically once you top up your balance."),
        preheader=_(f"« {campaign_name} » est en pause", f'"{campaign_name}" is paused'),
    )


@_localized
async def send_campaign_low_balance(to: str, *, campaign_name: str, remaining: Any, threshold: Any) -> bool:
    return await _notify(
        to, _("budget de campagne presque épuisé", "campaign budget running low"), _("Le budget d'une campagne s'épuise", "A campaign is running out of budget"),
        _(f"Le budget de votre campagne « {campaign_name} » est passé sous le seuil d'alerte.", f'The budget of your campaign "{campaign_name}" has fallen below the alert threshold.'),
        icon="warning",
        rows={_("Budget restant", "Remaining budget"): f"${remaining}", _("Seuil d'alerte", "Alert threshold"): f"${threshold}"},
        outro=_("Ajoutez du budget pour poursuivre la diffusion sans interruption.", "Add budget to keep delivery running without interruption."),
        preheader=_(f"Il reste ${remaining}", f"${remaining} left"),
    )


@_localized
async def send_channel_approved(to: str, *, channel_name: str) -> bool:
    return await _notify(
        to, _("chaîne approuvée", "channel approved"), _("Votre chaîne est approuvée", "Your channel is approved"),
        _(f"Votre chaîne « {channel_name} » est validée. Appuyez sur Démarrer dans votre tableau de bord ", f'Your channel "{channel_name}" is approved. Press Start in your dashboard ') +
        _("pour commencer à recevoir des publicités.", "to begin receiving ads."),
        icon="check",
        outro=_("Les 72 premières heures sont une période de confiance, limitée à une publicité par jour.", "The first 72 hours are a trust period, limited to one ad per day."),
        preheader=_(f"« {channel_name} » est approuvée", f'"{channel_name}" is approved'),
    )


@_localized
async def send_channel_not_started_reminder(to: str, *, channel_name: str) -> bool:
    return await _notify(
        to, _("démarrez votre chaîne", "start your channel"), _("Votre chaîne ne génère pas encore de revenus", "Your channel is not earning yet"),
        _(f"« {channel_name} » est approuvée mais n'a pas encore été démarrée. ", f'"{channel_name}" is approved but has not been started. ') +
        _("En attendant, elle ne reçoit aucune publicité.", "Until then it receives no ads."),
        icon="alert",
        outro=_("Ouvrez la chaîne dans votre tableau de bord et appuyez sur Démarrer.", "Open the channel in your dashboard and press Start."),
        preheader=_(f"« {channel_name} » attend son démarrage", f'"{channel_name}" is waiting to be started'),
    )


@_localized
async def send_channel_rejected(to: str, *, channel_name: str, reason: str) -> bool:
    return await _notify(
        to, _("chaîne refusée", "channel rejected"), _("Votre chaîne n'a pas été validée", "Your channel was not approved"),
        _(f"Votre chaîne « {channel_name} » n'a pas passé la modération.", f'Your channel "{channel_name}" did not pass moderation.'),
        icon="alert", rows={_("Motif", "Reason"): reason},
        preheader=_(f"« {channel_name} » : voir le motif", f'"{channel_name}": see the reason'),
    )


@_localized
async def send_channel_suspended(to: str, *, channel_name: str, reason: str) -> bool:
    return await _notify(
        to, _("chaîne suspendue", "channel suspended"), _("Votre chaîne est suspendue", "Your channel is suspended"),
        _(f"La diffusion sur votre chaîne « {channel_name} » a été suspendue.", f'Delivery on your channel "{channel_name}" has been suspended.'),
        icon="alert", rows={_("Motif", "Reason"): reason},
        outro=_("Corrigez le problème, puis contactez le support pour la réactiver.", "Fix the issue, then contact support to reactivate it."),
        preheader=_(f"« {channel_name} » est suspendue", f'"{channel_name}" is suspended'),
    )


@_localized
async def send_bot_rights_required(to: str, *, channel_name: str, details: str) -> bool:
    return await _notify(
        to, _("droits administrateur requis", "admin rights required"), _("Vérifiez les droits du bot", "Check the bot permissions"),
        _(f"@{settings.BOT_USERNAME} n'a pas pu vérifier ses droits d'administrateur sur « {channel_name} ».", f'@{settings.BOT_USERNAME} could not verify its administrator rights on "{channel_name}".'),
        icon="alert", rows={_("Détail", "Details"): details},
        outro=_("Rétablissez les permissions de publication et de suppression des messages.", "Restore the permissions to post and delete messages."),
        preheader=_(f"Action requise sur « {channel_name} »", f'Action required on "{channel_name}"'),
    )


@_localized
async def send_channel_suspended_bot_removed(to: str, *, channel_name: str) -> bool:
    return await send_channel_suspended(
        to, channel_name=channel_name,
        reason=_(f"@{settings.BOT_USERNAME} n'est plus administrateur de la chaîne.", f"@{settings.BOT_USERNAME} is no longer an administrator of the channel."),
    )


@_localized
async def send_withdrawal_paid(to: str, *, amount: Any, tx_hash: str | None) -> bool:
    return await _notify(
        to, _("retrait envoyé", "withdrawal sent"), _("Votre retrait a été envoyé", "Your withdrawal has been sent"),
        _("Nous avons procédé au paiement de votre retrait.", "We have paid out your withdrawal."),
        icon="check",
        rows={_("Montant", "Amount"): f"${amount} USDT", _("Transaction", "Transaction"): tx_hash or _("en attente de confirmation", "pending confirmation")},
        preheader=_(f"${amount} USDT envoyés", f"${amount} USDT sent"),
    )


@_localized
async def send_withdrawal_rejected(to: str, *, amount: Any, reason: str) -> bool:
    return await _notify(
        to, _("retrait refusé", "withdrawal rejected"), _("Votre demande de retrait a été refusée", "Your withdrawal request was rejected"),
        _(f"Votre demande de retrait de ${amount} n'a pas été approuvée. ", f"Your ${amount} withdrawal request was not approved. ") +
        _("Le montant a été recrédité sur votre solde disponible.", "The amount has been returned to your available balance."),
        icon="alert", rows={_("Motif", "Reason"): reason},
        preheader=_(f"Retrait de ${amount} refusé", f"${amount} withdrawal rejected"),
    )


@_localized
async def send_deposit_confirmed(to: str, *, amount: Any, network: str, fee: Any) -> bool:
    rows: dict[str, Any] = {_("Montant crédité", "Amount credited"): f"${amount} USDT", _("Réseau", "Network"): network}
    if fee and float(fee) > 0:
        rows[_("Frais de réseau retenus", "Network fee withheld")] = f"${fee} USDT"
    return await _notify(
        to, _("dépôt confirmé", "deposit confirmed"), _("Votre dépôt est confirmé", "Your deposit is confirmed"),
        _("Votre dépôt a été confirmé et crédité sur votre solde.", "Your deposit has been confirmed and credited to your balance."),
        icon="check", rows=rows, preheader=_(f"${amount} USDT crédités", f"${amount} USDT credited"),
    )


@_localized
async def send_verification_code(to: str, *, code: str) -> bool:
    """Code à 6 chiffres de vérification d'email."""
    title = _("Voici votre code", "Here is your code")
    intro = _("Saisissez ce code de vérification pour confirmer votre adresse email sur AdsKinz.", "Enter this verification code to confirm your email address on AdsKinz.")
    outro = _("Ce code expire dans 3 heures. Ne le partagez jamais. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.", "This code expires in 3 hours. Never share it. If you did not request it, ignore this email.")
    return await send_email(
        to,
        _("AdsKinz : confirmez votre adresse email", "AdsKinz: confirm your email address"),
        _render(title, intro, {_("Code de vérification", "Verification code"): code}, outro),
        _render_html(title=title, intro=intro, code=code, outro=outro, icon="lock",
                     preheader=_(f"Votre code : {code}", f"Your code: {code}")),
    )


async def send_admin_login_code(to: str, *, code: str) -> bool:
    """Code à usage unique de la console interne."""
    title = "Code de connexion à la console"
    intro = "Un code de connexion à la console interne a été demandé. Saisissez-le avec le mot de passe de la console."
    outro = "Ce code expire dans 10 minutes et ne sert qu'une fois. Si vous n'avez rien demandé, ignorez cet email."
    return await send_email(
        to,
        "AdsKinz : code de connexion à la console",
        _render(title, intro, {"Code de connexion": code}, outro),
        _render_html(title=title, intro=intro, code=code, outro=outro, icon="lock",
                     preheader=f"Votre code : {code}"),
    )


async def send_admin_alert(subject: str, detail: str) -> bool:
    """Alerte d'exploitation envoyée à l'opérateur."""
    return await send_email(
        settings.ADMIN_ALERT_EMAIL, f"[AdsKinz] {subject}", detail,
        _render_html(title=subject, intro=detail, icon="warning", button=None),
    )
