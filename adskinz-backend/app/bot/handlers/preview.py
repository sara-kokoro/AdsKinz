"""/essai : l'annonceur reçoit sa dernière pub au format riche, en privé."""

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import Message
from sqlalchemy import select

from app.bot.rich import build_rich_html, send_rich
from app.database import SessionLocal
from app.models.accounts import UserAccount, Advertiser
from app.models.campaigns import Campaign, CampaignCreative

router = Router(name="preview")


@router.message(Command("essai"), F.chat.type == "private")
async def preview_command(message: Message) -> None:
    async with SessionLocal() as session:
        creative = (
            await session.execute(
                select(CampaignCreative)
                .join(Campaign, Campaign.id == CampaignCreative.campaign_id)
                .join(Advertiser, Advertiser.id == Campaign.advertiser_id)
                .join(UserAccount, UserAccount.id == Advertiser.account_id)
                .where(UserAccount.telegram_id == message.from_user.id)
                .order_by(Campaign.created_at.desc(), CampaignCreative.position)
                .limit(1)
            )
        ).scalar_one_or_none()
    if creative is None:
        await message.answer("Aucune campagne liée à ce compte Telegram.")
        return
    error = await send_rich(
        message.chat.id,
        build_rich_html(
            creative.ad_text,
            creative.image_url,
            creative.button_label,
            creative.destination_url,
        ),
    )
    if error:
        await message.answer(f"Telegram a refusé le message riche : {error}", parse_mode=None)
