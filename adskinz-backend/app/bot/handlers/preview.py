"""/essai : l'annonceur reçoit sa dernière pub au format riche, en privé."""

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import Message
from sqlalchemy import select

from app.bot.rich import build_variants, send_rich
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
    for letter, rich_html in zip("ABC", variants):
        await message.answer(f"Variante {letter}", parse_mode=None)
        error = await send_rich(message.chat.id, rich_html)
        if error:
            await message.answer(f"Telegram a refusé la variante {letter} : {error}", parse_mode=None)
