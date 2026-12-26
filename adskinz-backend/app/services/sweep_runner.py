"""Sweeps every credited BEP20 / TRC20 deposit, and retries failed ones."""

from __future__ import annotations

import asyncio
import logging
from datetime import UTC, datetime, timedelta

from sqlalchemy import or_, select

from app.config import settings
from app.database import session_scope
from app.models.finance import Bep20Sweep, Deposit, Trc20Sweep, WalletAddress
from app.services import bep20_sweep_service, btc_sweep_service, eth_sweep_service, trc20_sweep_service

logger = logging.getLogger(__name__)
_lock = asyncio.Lock()  # one sweep at a time: the gas wallet has a single nonce
_last_error: dict[str, str | None] = {"btc": None}
RETRY_AFTER = timedelta(minutes=15)


async def run_pending_sweeps() -> None:
    if _lock.locked():
        return
    async with _lock:
        if settings.ENABLE_BTC_SWEEP:
            try:
                await btc_sweep_service.sweep()
                _last_error["btc"] = None
            except Exception as exc:  # noqa: BLE001
                _last_error["btc"] = str(exc)
                logger.warning("btc.sweep_failed error=%s", exc)
        jobs = (
            ("bnb", settings.ENABLE_BEP20_SWEEP, Bep20Sweep, bep20_sweep_service.sweep_bep20_deposit),
            ("eth", settings.ENABLE_ETH_SWEEP, Bep20Sweep, eth_sweep_service.sweep_eth_deposit),
            ("trc20", settings.ENABLE_TRC20_SWEEP, Trc20Sweep, trc20_sweep_service.sweep_trc20_deposit),
        )
        for network, is_on, model, sweep in jobs:
            if not is_on:
                continue
            async with session_scope() as session:
                ids = (
                    await session.execute(
                        select(Deposit.id)
                        .join(
                            WalletAddress,
                            (WalletAddress.advertiser_id == Deposit.advertiser_id)
                            & (WalletAddress.network == Deposit.network)
                            & (WalletAddress.address == Deposit.derived_address),
                        )
                        .outerjoin(model, model.deposit_id == Deposit.id)
                        .where(
                            Deposit.network == network,
                            Deposit.credited.is_(True),
                            or_(
                                model.id.is_(None),
                                model.status == "pending",
                                (model.status == "failed")
                                & (model.updated_at < datetime.now(UTC) - RETRY_AFTER),
                            ),
                        )
                        .limit(20)
                    )
                ).scalars().all()
            for deposit_id in ids:
                try:
                    async with session_scope() as session:
                        deposit = (
                            await session.execute(select(Deposit).where(Deposit.id == deposit_id))
                        ).scalar_one()
                        wallet = (
                            await session.execute(
                                select(WalletAddress).where(
                                    WalletAddress.advertiser_id == deposit.advertiser_id,
                                    WalletAddress.network == network,
                                )
                            )
                        ).scalar_one()
                        await sweep(session, deposit, wallet)
                except Exception as exc:  # noqa: BLE001
                    logger.warning("sweep.failed deposit=%s error=%s", deposit_id, exc)


def last_error(network: str) -> str | None:
    return _last_error.get(network)
