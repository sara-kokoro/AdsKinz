"""/essai : l'annonceur reçoit sa dernière pub au format riche, en privé."""

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import Message
from sqlalchemy import select

from app.bot.rich import COLORS, FORMATS, build_variants, extra_variants, send_rich
from app.database import SessionLocal
from app.models.accounts import UserAccount, Advertiser
from app.models.campaigns import Campaign, CampaignCreative

router = Router(name="preview")


@router.message(Command("essai"), F.chat.type == "private")
async def preview_command(message: Message) -> None:
    async with SessionLocal() as session:
        creative = (
            await session.execute(
                select(CampaignCreative, Campaign.name)
                .join(Campaign, Campaign.id == CampaignCreative.campaign_id)
                .join(Advertiser, Advertiser.id == Campaign.advertiser_id)
                .join(UserAccount, UserAccount.id == Advertiser.account_id)
                .where(UserAccount.telegram_id == message.from_user.id)
                .order_by(Campaign.created_at.desc(), CampaignCreative.position)
                .limit(1)
            )
        ).first()
    if creative is None:
        await message.answer("Aucune campagne liée à ce compte Telegram.")
        return
    creative, name = creative
    variants = build_variants(
        creative.brand_name or name,
        creative.ad_text,
        creative.image_url,
        creative.button_label,
        creative.destination_url,
    )
    variants += extra_variants(
        creative.brand_name or name,
        creative.ad_text,
        creative.image_url,
        creative.destination_url,
    )
    for letter, rich_html in zip("ABCDEFG", variants):
        await message.answer(f"Variante {letter}", parse_mode=None)
        error = await send_rich(message.chat.id, rich_html)
        if error:
            await message.answer(f"Telegram a refusé la variante {letter} : {error}", parse_mode=None)


@router.message(Command("format"), F.chat.type == "private")
async def format_command(message: Message) -> None:
    """/format carte rouge : appliqué à la dernière campagne ; /format 2 titre vert : un créatif."""
    words = (message.text or "").lower().split()[1:]
    number = int(words.pop(0)) if words and words[0].isdigit() else None
    ad_format = {"normal": "classic"}.get(words[0], words[0]) if words else ""
    color = COLORS.get(words[1] if len(words) > 1 else "bleu")
    if ad_format not in FORMATS or color is None:
        await message.answer(
            "Exemple : /format carte rouge\nFormats : normal, carte, titre, tableau\n"
            "Couleurs : bleu, vert, rouge", parse_mode=None,
        )
        return
    async with SessionLocal() as session:
        campaign_id = (
            await session.execute(
                select(Campaign.id)
                .join(Advertiser, Advertiser.id == Campaign.advertiser_id)
                .join(UserAccount, UserAccount.id == Advertiser.account_id)
                .where(UserAccount.telegram_id == message.from_user.id)
                .order_by(Campaign.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        creatives = (
            await session.execute(
                select(CampaignCreative)
                .where(CampaignCreative.campaign_id == campaign_id)
                .order_by(CampaignCreative.position)
            )
        ).scalars().all() if campaign_id else []
        if number is not None:
            creatives = creatives[number - 1 : number] if number > 0 else []
        for creative in creatives:
            creative.ad_format, creative.button_color = ad_format, color
        await session.commit()
    await message.answer(
        f"{len(creatives)} créatif(s) mis à jour." if creatives else "Aucun créatif trouvé.",
        parse_mode=None,
    )
