"""Click fraud scoring and anomaly detection.

Scoring is deliberately conservative and *never* blocks a user: a suspicious
click is still redirected to the advertiser's destination, it is simply not
billed. Blocking real people to save a fraction of a cent would cost the
advertiser far more than the fraud itself.
"""

from __future__ import annotations

import hashlib
import logging
import re
import statistics
import uuid
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import Integer, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import lazyload

from app.config import settings
from app.models.tracking import Anomaly, Click, ScheduledPost, ViewSnapshot
from app.redis_client import claim_once, click_velocity

logger = logging.getLogger(__name__)

# Signals, each contributing to a 0..1 score.
_W_VELOCITY_HIGH = Decimal("0.45")
_W_VELOCITY_EXTREME = Decimal("0.75")
_W_BOT_UA = Decimal("0.70")  # atteint le seuil : un robot n’est jamais facturé
_W_MISSING_UA = Decimal("0.30")
_W_DUPLICATE = Decimal("0.80")
_W_NO_REFERER = Decimal("0.05")
_W_HEADLESS = Decimal("0.50")

_BOT_UA_RE = re.compile(
    r"(bot|crawl|spider|scrap|curl|wget|python-requests|httpx|axios|okhttp|"
    r"java/|go-http|libwww|phantomjs|headless)",
    re.IGNORECASE,
)
_KNOWN_BROWSER_RE = re.compile(
    r"(Mozilla/5\.0|Telegram|TelegramBot|Safari|Chrome|Firefox|Edg/)", re.IGNORECASE
)

VELOCITY_WINDOW_SECONDS = 300
VELOCITY_HIGH = 8
VELOCITY_EXTREME = 20

# --- Purchased-views signals (a post whose views were bought, not earned) ---
# A post needs this many billed views before its own CTR is statistically
# meaningful enough to compare against anything.
MIN_VIEWS_FOR_CTR_CHECK = 200
# A channel needs at least this many qualifying posts before its own click
# behaviour is trusted as a "baseline" to compare a single post against.
MIN_POSTS_FOR_BASELINE = 5
# A post's CTR at or below this fraction of its channel's baseline CTR is
# flagged — bought views don't click, so a real fraud case collapses far
# below this, not just "a bit under average".
CTR_COLLAPSE_RATIO = Decimal("0.20")

# A post needs at least this many view-poll snapshots before "is one of
# them a burst?" is meaningful.
MIN_SNAPSHOTS_FOR_BURST_CHECK = 4
# One interval's delta must clear both of these to count as a burst: an
# absolute floor (so a tiny channel's normal noise never trips it) and a
# multiple of the post's own typical interval (so it's relative to what's
# normal for that post, not a global constant).
BURST_MIN_ABSOLUTE_VIEWS = 150
BURST_MULTIPLIER = Decimal("6")


async def score_click(
    session: AsyncSession,
    *,
    tracking_id: str,
    ip_hash: str | None,
    user_agent: str | None,
    referer: str | None = None,
    scheduled_post_id: uuid.UUID | None = None,
) -> tuple[Decimal, list[str]]:
    """Return ``(score, reasons)`` in the 0..1 range.

    A score at or above ``FRAUD_SCORE_BILLING_THRESHOLD`` means "do not bill".
    """
    score = Decimal("0")
    reasons: list[str] = []

    # 1. Duplicate click on the same tracking id — the strongest signal.
    #    Redis handles the hot path; the database is the fallback.
    #    A post's tracking id is shared by every reader, so a duplicate is the
    #    same link AND the same visitor (IP hash + device), never the link alone.
    agent = (user_agent or "")[:1000] or None  # same shape as Click.user_agent
    visitor = hashlib.sha256(f"{ip_hash}|{agent}".encode()).hexdigest()[:32]
    first_time = await claim_once(f"click:{scheduled_post_id or tracking_id}:{visitor}", ttl=3600)
    if not first_time:
        score += _W_DUPLICATE
        reasons.append("duplicate_tracking_id")
    else:
        already = (
            await session.execute(
                select(func.count())
                .select_from(Click)
                .where(
                    # Bouton et liens du texte d'un même post comptent une fois.
                    Click.scheduled_post_id == scheduled_post_id
                    if scheduled_post_id
                    else Click.tracking_id == tracking_id,
                    Click.ip_hash == ip_hash,
                    Click.user_agent == agent,
                )
            )
        ).scalar_one()
        if already:
            score += _W_DUPLICATE
            reasons.append("duplicate_tracking_id")

    # 2. Click velocity from the same hashed IP.
    if ip_hash:
        hits = await click_velocity(ip_hash, window=VELOCITY_WINDOW_SECONDS)
        if hits < 0:  # Redis unavailable, fall back to a database count
            since = datetime.now(UTC) - timedelta(seconds=VELOCITY_WINDOW_SECONDS)
            hits = (
                await session.execute(
                    select(func.count())
                    .select_from(Click)
                    .where(Click.ip_hash == ip_hash, Click.clicked_at >= since)
                )
            ).scalar_one()
        if hits >= VELOCITY_EXTREME:
            score += _W_VELOCITY_EXTREME
            reasons.append(f"extreme_velocity:{hits}")
        elif hits >= VELOCITY_HIGH:
            score += _W_VELOCITY_HIGH
            reasons.append(f"high_velocity:{hits}")

    # 3. User agent heuristics.
    ua = (user_agent or "").strip()
    if not ua:
        score += _W_MISSING_UA
        reasons.append("missing_user_agent")
    elif _BOT_UA_RE.search(ua):
        score += _W_BOT_UA
        reasons.append("bot_user_agent")
    elif not _KNOWN_BROWSER_RE.search(ua):
        score += _W_HEADLESS
        reasons.append("unrecognised_user_agent")

    # 4. Missing referer is weak on its own; Telegram in-app browsers often
    #    omit it, so it only nudges the score.
    if not referer:
        score += _W_NO_REFERER
        reasons.append("no_referer")

    final = min(Decimal("1.00"), score).quantize(Decimal("0.01"))
    return final, reasons


def should_bill(score: Decimal) -> bool:
    return score < settings.FRAUD_SCORE_BILLING_THRESHOLD


async def record_anomaly(
    session: AsyncSession,
    *,
    kind: str,
    subject_id: uuid.UUID | None,
    subject_label: str,
    reason: str,
    score: Decimal,
    details: dict | None = None,
) -> Anomaly | None:
    """Persist a finding, de-duplicated over a 24 hour window."""
    since = datetime.now(UTC) - timedelta(hours=24)
    # `.first()` rather than `.scalar_one_or_none()`: when the scheduler runs
    # without its Redis lock (or on several workers), two runs can insert the
    # same finding concurrently, and a strict "at most one row" read would then
    # crash the whole fraud scan on every tick from that point on.
    existing = (
        await session.execute(
            select(Anomaly)
            .where(
                Anomaly.kind == kind,
                Anomaly.subject_id == subject_id,
                Anomaly.reason == reason,
                Anomaly.detected_at >= since,
                Anomaly.resolved.is_(False),
            )
            .order_by(Anomaly.detected_at.asc())
            .limit(1)
        )
    ).scalars().first()
    if existing is not None:
        existing.score = max(existing.score, score)
        return existing

    anomaly = Anomaly(
        kind=kind,
        subject_id=subject_id,
        subject_label=subject_label,
        reason=reason,
        score=score,
        details=details,
    )
    session.add(anomaly)
    logger.info("anomaly.detected kind=%s subject=%s reason=%s", kind, subject_label, reason)
    return anomaly


async def scan_campaign_ctr(session: AsyncSession) -> int:
    """Flag campaigns whose CTR is implausibly high for Telegram inventory.

    A genuine channel ad rarely exceeds a few percent; anything above 25% over a
    meaningful volume is worth a human look.
    """
    from app.models.campaigns import Campaign

    rows = (
        await session.execute(
            select(Campaign).where(Campaign.impressions >= 1000, Campaign.clicks > 0)
        )
    ).scalars().unique().all()

    flagged = 0
    for campaign in rows:
        ctr = campaign.clicks / campaign.impressions
        if ctr >= 0.25:
            await record_anomaly(
                session,
                kind="campaign",
                subject_id=campaign.id,
                subject_label=campaign.name,
                reason=f"Abnormally high CTR ({ctr * 100:.1f}%)",
                score=Decimal("0.80"),
                details={"ctr": round(ctr, 4), "clicks": campaign.clicks,
                         "impressions": campaign.impressions},
            )
            flagged += 1
    return flagged


async def scan_channel_view_spikes(session: AsyncSession) -> int:
    """Flag channels whose ad views far exceed their declared subscriber count."""
    from app.models.placements import Channel
    from app.models.tracking import ScheduledPost

    since = datetime.now(UTC) - timedelta(days=7)
    rows = (
        await session.execute(
            select(
                Channel,
                func.coalesce(func.max(ScheduledPost.last_view_count), 0).label("peak"),
            )
            .options(lazyload(Channel.publisher))
            .join(ScheduledPost, ScheduledPost.channel_id == Channel.id)
            .where(ScheduledPost.posted_at >= since)
            .group_by(Channel.id)
        )
    ).all()

    flagged = 0
    for channel, peak in rows:
        if channel.subscriber_count and peak > channel.subscriber_count * 3:
            await record_anomaly(
                session,
                kind="channel",
                subject_id=channel.id,
                subject_label=channel.name,
                reason=(
                    f"Ad views ({peak}) far exceed the declared subscriber count "
                    f"({channel.subscriber_count})"
                ),
                score=Decimal("0.70"),
                details={"peak_views": int(peak), "subscribers": channel.subscriber_count},
            )
            flagged += 1
    return flagged


async def scan_unbilled_click_ratio(session: AsyncSession) -> int:
    """Flag campaigns where most recent clicks were rejected as fraudulent."""
    from app.models.campaigns import Campaign

    since = datetime.now(UTC) - timedelta(hours=24)
    rows = (
        await session.execute(
            select(
                Click.campaign_id,
                func.count().label("total"),
                func.sum(func.cast(Click.billed, Integer)).label("billed"),
            )
            .where(Click.clicked_at >= since)
            .group_by(Click.campaign_id)
            .having(func.count() >= 50)
        )
    ).all()

    flagged = 0
    for campaign_id, total, billed in rows:
        billed = int(billed or 0)
        rejected_ratio = 1 - (billed / total)
        if rejected_ratio >= 0.5:
            campaign = await session.get(Campaign, campaign_id)
            await record_anomaly(
                session,
                kind="campaign",
                subject_id=campaign_id,
                subject_label=campaign.name if campaign else str(campaign_id),
                reason=f"{rejected_ratio * 100:.0f}% of clicks rejected as invalid in 24h",
                score=Decimal("0.65"),
                details={"clicks": int(total), "billed": billed},
            )
            flagged += 1
    return flagged


async def scan_channel_ctr_baseline(session: AsyncSession) -> int:
    """Flag a post whose CTR collapses far below its own channel's baseline.

    This is the strongest purchased-views signal: a channel's audience has a
    fairly stable click behaviour post to post. Bought views never click, so
    a post padded with an SMM panel order shows a CTR that craters relative
    to everything else on the *same* channel — not just "below average" for
    the platform, which varies a lot channel to channel.
    """
    from app.models.placements import Channel

    since = datetime.now(UTC) - timedelta(days=30)

    posts = (
        await session.execute(
            select(ScheduledPost).where(
                ScheduledPost.posted_at >= since,
                ScheduledPost.billed_views >= MIN_VIEWS_FOR_CTR_CHECK,
            )
        )
    ).scalars().unique().all()
    if not posts:
        return 0

    post_ids = [p.id for p in posts]
    clicks_by_post: dict[uuid.UUID, int] = dict(
        (await session.execute(
            select(Click.scheduled_post_id, func.count().label("n"))
            .where(Click.scheduled_post_id.in_(post_ids))
            .group_by(Click.scheduled_post_id)
        )).all()
    )

    by_channel: dict[uuid.UUID, list[ScheduledPost]] = defaultdict(list)
    for post in posts:
        by_channel[post.channel_id].append(post)

    flagged = 0
    for channel_id, channel_posts in by_channel.items():
        if len(channel_posts) < MIN_POSTS_FOR_BASELINE:
            continue
        total_views = sum(p.billed_views for p in channel_posts)
        total_clicks = sum(clicks_by_post.get(p.id, 0) for p in channel_posts)
        if total_views == 0 or total_clicks == 0:
            continue
        baseline_ctr = total_clicks / total_views

        for post in channel_posts:
            post_clicks = clicks_by_post.get(post.id, 0)
            post_ctr = post_clicks / post.billed_views
            if post_ctr > baseline_ctr * float(CTR_COLLAPSE_RATIO):
                continue
            channel = await session.get(Channel, channel_id)
            await record_anomaly(
                session,
                kind="channel",
                subject_id=channel_id,
                subject_label=channel.name if channel else str(channel_id),
                reason=(
                    f"A post's CTR ({post_ctr * 100:.2f}%) collapsed to "
                    f"{(post_ctr / baseline_ctr * 100) if baseline_ctr else 0:.0f}% of this "
                    f"channel's own baseline ({baseline_ctr * 100:.2f}%) — consistent with "
                    f"purchased views that don't click"
                ),
                score=Decimal("0.80"),
                details={
                    "scheduled_post_id": str(post.id),
                    "tracking_id": post.tracking_id,
                    "post_views": post.billed_views,
                    "post_clicks": post_clicks,
                    "channel_baseline_ctr": round(baseline_ctr, 5),
                    "channel_posts_sampled": len(channel_posts),
                },
            )
            flagged += 1
    return flagged


async def scan_view_bursts(session: AsyncSession) -> int:
    """Flag a single 15-minute poll that added an implausible view burst.

    Organic Telegram views trickle in as subscribers open the app over
    hours; any one poll interval usually adds a small, fairly steady slice
    of a post's eventual total. An SMM panel instead delivers its order in
    one or two batches, so one snapshot's delta dwarfs every other snapshot
    for the same post — a shape genuine traffic essentially never produces.
    """
    since = datetime.now(UTC) - timedelta(hours=48)
    snapshots = (
        await session.execute(
            select(ViewSnapshot)
            .where(ViewSnapshot.polled_at >= since)
            .order_by(ViewSnapshot.scheduled_post_id, ViewSnapshot.polled_at)
        )
    ).scalars().all()

    by_post: dict[uuid.UUID, list[ViewSnapshot]] = defaultdict(list)
    for snap in snapshots:
        by_post[snap.scheduled_post_id].append(snap)

    flagged = 0
    for post_id, rows in by_post.items():
        if len(rows) < MIN_SNAPSHOTS_FOR_BURST_CHECK:
            continue
        latest = rows[-1]
        if latest.delta < BURST_MIN_ABSOLUTE_VIEWS:
            continue
        prior_deltas = [r.delta for r in rows[:-1] if r.delta > 0]
        if not prior_deltas:
            continue
        avg_prior = sum(prior_deltas) / len(prior_deltas)
        if avg_prior <= 0 or latest.delta < avg_prior * float(BURST_MULTIPLIER):
            continue

        post = await session.get(ScheduledPost, post_id)
        if post is None:
            continue
        channel = post.channel
        await record_anomaly(
            session,
            kind="channel",
            subject_id=post.channel_id,
            subject_label=channel.name if channel else str(post.channel_id),
            reason=(
                f"One 15-minute poll added {latest.delta} views — "
                f"{latest.delta / avg_prior:.1f}x this post's typical interval "
                f"({avg_prior:.0f} views) — consistent with a bulk view-delivery service"
            ),
            score=Decimal("0.70"),
            details={
                "scheduled_post_id": str(post_id),
                "tracking_id": post.tracking_id,
                "burst_delta": latest.delta,
                "typical_delta": round(avg_prior, 1),
                "polled_at": latest.polled_at.isoformat(),
            },
        )
        flagged += 1
    return flagged


# --------------------------------------------------------------------------- #
# Fake-view profile detector
# --------------------------------------------------------------------------- #
# Combine several *independent* weak signals about how a channel's ad posts
# collect views. Any one of them can happen organically; two together almost
# never do. The detector only records an anomaly for an admin to review — it
# never suspends, never withholds money by itself.
FAKE_VIEW_WINDOW_HOURS = 72  # shape analysis uses the 15-minute snapshots of recent posts
FAKE_VIEW_SHAPE_MIN_AGE_HOURS = 12
FAKE_VIEW_SHAPE_MIN_VIEWS = 150
FAKE_VIEW_SHAPE_MIN_SNAPSHOTS = 12
FAKE_VIEW_EARLY_HOURS = 2
FAKE_VIEW_EARLY_SHARE_MAX = 0.10  # < 10 % of a post's views in its first 2 h is "late delivery"
FAKE_VIEW_DRIP_CV_MAX = 0.35  # near-constant interval deltas = drip-feed from a panel
FAKE_VIEW_REACH_WINDOW_DAYS = 7
FAKE_VIEW_REACH_MIN_POSTS = 3
FAKE_VIEW_REACH_MEDIAN_MIN = 1.0  # median post reaches more views than the channel has subscribers
FAKE_VIEW_LOCKSTEP_MIN_POSTS = 4
FAKE_VIEW_LOCKSTEP_SPREAD_MAX = 0.06  # all totals within 6 % of each other
FAKE_VIEW_ROUND_MIN_POSTS = 3  # …or at least 3 totals that are exact multiples of 100
FAKE_VIEW_MIN_TOTAL = 200
_W_FAKE_SHAPE = Decimal("0.30")
_W_FAKE_REACH = Decimal("0.40")
_W_FAKE_LOCKSTEP = Decimal("0.30")
FAKE_VIEW_FLAG_SCORE = Decimal("0.55")  # needs at least two different signals


def _post_delivery_shape(rows: list[ViewSnapshot], posted_at: datetime, now: datetime) -> dict | None:
    """Describe how one post's cumulative views arrived; ``None`` if the data is too thin to judge."""
    if len(rows) < FAKE_VIEW_SHAPE_MIN_SNAPSHOTS:
        return None
    age_hours = (now - posted_at).total_seconds() / 3600
    total = rows[-1].view_count_cumulative
    if age_hours < FAKE_VIEW_SHAPE_MIN_AGE_HOURS or total < FAKE_VIEW_SHAPE_MIN_VIEWS:
        return None

    early_cutoff = posted_at + timedelta(hours=FAKE_VIEW_EARLY_HOURS)
    early = 0
    for r in rows:
        if r.polled_at <= early_cutoff:
            early = r.view_count_cumulative
    early_share = early / total if total else 0.0

    window = [r.delta for r in rows if r.polled_at <= posted_at + timedelta(hours=12) and r.delta > 0]
    cv = None
    if len(window) >= FAKE_VIEW_SHAPE_MIN_SNAPSHOTS:
        mean = statistics.fmean(window)
        cv = statistics.pstdev(window) / mean if mean > 0 else None

    late = early_share < FAKE_VIEW_EARLY_SHARE_MAX
    drip = cv is not None and cv < FAKE_VIEW_DRIP_CV_MAX
    return {
        "total_views": int(total),
        "early_share": round(early_share, 3),
        "interval_cv": round(cv, 3) if cv is not None else None,
        "late_delivery": late,
        "drip_feed": drip,
    }


async def scan_fake_view_profile(session: AsyncSession) -> int:
    """Flag channels whose ad views look purchased, from several independent signals.

    1. Delivery shape — organic views are front-loaded and decay; panel views arrive late
       or as a constant drip (needs the 15-minute view snapshots).
    2. Implausible reach — the median recent ad post gets more views than the channel has
       subscribers.
    3. Lock-step totals — several posts end on (almost) the same view count, or on exact
       round numbers, as a fixed "package" would.
    """
    from app.models.placements import Channel

    now = datetime.now(UTC)

    # ---- signal 1: delivery shape, from snapshots of recent posts ----
    since = now - timedelta(hours=FAKE_VIEW_WINDOW_HOURS)
    posts = (
        await session.execute(
            select(ScheduledPost.id, ScheduledPost.channel_id, ScheduledPost.posted_at)
            .where(ScheduledPost.posted_at >= since, ScheduledPost.posted_at.is_not(None))
        )
    ).all()
    post_info = {pid: (cid, at) for pid, cid, at in posts}
    shape_by_channel: dict[uuid.UUID, list[dict]] = defaultdict(list)
    if post_info:
        snaps = (
            await session.execute(
                select(ViewSnapshot)
                .where(ViewSnapshot.scheduled_post_id.in_(list(post_info)))
                .order_by(ViewSnapshot.scheduled_post_id, ViewSnapshot.polled_at)
            )
        ).scalars().all()
        grouped: dict[uuid.UUID, list[ViewSnapshot]] = defaultdict(list)
        for snap in snaps:
            grouped[snap.scheduled_post_id].append(snap)
        for pid, rows in grouped.items():
            channel_id, posted_at = post_info[pid]
            shape = _post_delivery_shape(rows, posted_at, now)
            if shape is not None:
                shape["scheduled_post_id"] = str(pid)
                shape_by_channel[channel_id].append(shape)

    # ---- signals 2 and 3: totals of the last 7 days ----
    reach_since = now - timedelta(days=FAKE_VIEW_REACH_WINDOW_DAYS)
    totals_rows = (
        await session.execute(
            select(ScheduledPost.channel_id, ScheduledPost.last_view_count)
            .where(
                ScheduledPost.posted_at >= reach_since,
                ScheduledPost.posted_at <= now - timedelta(hours=24),
                ScheduledPost.last_view_count >= FAKE_VIEW_MIN_TOTAL,
            )
        )
    ).all()
    totals_by_channel: dict[uuid.UUID, list[int]] = defaultdict(list)
    for channel_id, total in totals_rows:
        totals_by_channel[channel_id].append(int(total))

    candidate_ids = set(shape_by_channel) | set(totals_by_channel)
    if not candidate_ids:
        return 0
    channels = {
        c.id: c
        for c in (
            await session.execute(
                select(Channel).options(lazyload(Channel.publisher)).where(Channel.id.in_(list(candidate_ids)))
            )
        ).scalars().all()
    }

    flagged = 0
    for channel_id in candidate_ids:
        channel = channels.get(channel_id)
        if channel is None:
            continue
        score = Decimal("0")
        reasons: list[str] = []
        details: dict = {}

        shapes = shape_by_channel.get(channel_id, [])
        if len(shapes) >= 2:
            odd = [x for x in shapes if x["late_delivery"] or x["drip_feed"]]
            if len(odd) / len(shapes) >= 0.5:
                score += _W_FAKE_SHAPE
                kinds = sorted({k for x in odd for k, on in (("late delivery", x["late_delivery"]), ("constant drip", x["drip_feed"])) if on})
                reasons.append(f"{len(odd)}/{len(shapes)} recent posts have an unnatural view-delivery shape ({', '.join(kinds)})")
                details["delivery_shape"] = shapes

        totals = totals_by_channel.get(channel_id, [])
        if len(totals) >= FAKE_VIEW_REACH_MIN_POSTS and channel.subscriber_count:
            median_reach = statistics.median(totals) / channel.subscriber_count
            if median_reach >= FAKE_VIEW_REACH_MEDIAN_MIN:
                score += _W_FAKE_REACH
                reasons.append(
                    f"the median ad post reaches {median_reach:.2f}x the {channel.subscriber_count} subscribers"
                )
                details["median_reach"] = round(median_reach, 3)
                details["subscribers"] = channel.subscriber_count

        if len(totals) >= FAKE_VIEW_ROUND_MIN_POSTS:
            round_totals = [t for t in totals if t % 100 == 0]
            spread = (max(totals) - min(totals)) / max(totals)
            lockstep = len(totals) >= FAKE_VIEW_LOCKSTEP_MIN_POSTS and spread <= FAKE_VIEW_LOCKSTEP_SPREAD_MAX
            if lockstep or len(round_totals) >= FAKE_VIEW_ROUND_MIN_POSTS:
                score += _W_FAKE_LOCKSTEP
                reasons.append(
                    "post totals end on near-identical or round numbers "
                    f"({', '.join(str(t) for t in sorted(totals)[:6])})"
                )
                details["post_totals"] = sorted(totals)

        if score < FAKE_VIEW_FLAG_SCORE:
            continue
        await record_anomaly(
            session,
            kind="channel",
            subject_id=channel.id,
            subject_label=channel.name,
            reason="Possible purchased views: " + "; ".join(reasons),
            score=min(score, Decimal("0.95")),
            details=details,
        )
        flagged += 1
    return flagged
