"""What Neoglot costs per service and month, for the admin Spending tab.

Amounts come from four places, best first: the service's own billing API
(live), a reading saved earlier, an amount the owner typed in, or a published
list price (estimate). A service with none of them stays "missing" rather than
counting as zero, so the total never looks more complete than it is.

Months are UTC calendar months, which is how the billing APIs report.
"""

import calendar
import math
import os
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable, Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text

from . import tracking

router = APIRouter(prefix="/api/admin/spending")

HISTORY_MONTHS = 6
CACHE_SECONDS = 15 * 60
HTTP_TIMEOUT = 12.0
MONTH_PATTERN = r"^20\d{2}-(0[1-9]|1[0-2])$"


class BillingError(Exception):
    """A short reason that is safe to show on the dashboard."""


def _service(id: str, name: str, group: str, purpose: str, url: str, **extra: Any) -> dict[str, Any]:
    return {"id": id, "name": name, "group": group, "purpose": purpose, "billing_url": url, **extra}


SERVICES: list[dict[str, Any]] = [
    _service("cloudflare", "Cloudflare", "Hosting", "Stores lesson audio and photos", "https://dash.cloudflare.com/?to=/:account/billing"),
    _service(
        "render", "Render", "Hosting", "Runs the app's server", "https://dashboard.render.com/billing",
        # Plan 1c-2g ($25) plus the 1 GB disk ($0.25); the owner upgraded on 2026-11-23.
        estimate=25.25, estimate_from="2026-12",
        estimate_note="List price for the server and its disk. Render does not report bills automatically.",
    ),
    _service("vercel", "Vercel", "Hosting", "Runs the website", "https://vercel.com/account/billing"),
    _service(
        "neon", "Neon", "Hosting", "Learner database", "https://console.neon.tech/app/billing",
        estimate=0.0, estimate_from="2026-12", estimate_note="On the free plan when checked on Dec 15, 2026.",
    ),
    _service("openrouter", "OpenRouter", "AI and voice", "Tutor, coach, transcription and dictation", "https://openrouter.ai/settings/credits"),
    _service("openai", "OpenAI API", "AI and voice", "AI text and speech", "https://platform.openai.com/settings/organization/billing"),
    _service("elevenlabs", "ElevenLabs", "AI and voice", "Lesson voices and Neo calls", "https://elevenlabs.io/app/subscription"),
    _service("gemini", "Google Gemini", "AI and voice", "Photos and voice checks, prepaid AI Studio credit", "https://console.cloud.google.com/billing"),
    # Postpaid homes of the live AI features (2026-12-31); $0 until a switch in ai_providers.py is on.
    _service("google-cloud", "Google Cloud AI", "AI and voice", "Tutor voice and dictation, once switched on", "https://console.cloud.google.com/billing"),
    _service("azure-openai", "Azure OpenAI", "AI and voice", "Tutor, coach and transcription, once switched on", "https://portal.azure.com/#view/Microsoft_Azure_CostManagement"),
    _service("azure", "Azure Speech", "AI and voice", "Pronunciation scores", "https://portal.azure.com/#view/Microsoft_Azure_CostManagement"),
    _service("simli", "Simli", "AI and voice", "Neo's moving face", "https://app.simli.com"),
    _service("liveavatar", "LiveAvatar", "AI and voice", "Avatar trial", "https://app.liveavatar.com"),
    _service("expo", "Expo", "App and accounts", "App builds and updates", "https://expo.dev/settings/billing"),
    _service("clerk", "Clerk", "App and accounts", "Learner sign-in", "https://dashboard.clerk.com"),
    _service("sentry", "Sentry", "App and accounts", "Crash reports", "https://sentry.io/settings/billing/"),
    _service("apple", "Apple Developer", "App and accounts", "iPhone app", "https://developer.apple.com/account"),
    _service("google-play", "Google Play", "App and accounts", "Android app", "https://play.google.com/console"),
    _service("domain", "learnspanglish.app", "App and accounts", "Web address", "https://dash.cloudflare.com/?to=/:account/domains"),
    _service("claude", "Claude", "Work tools", "Building the app", "https://claude.ai/settings/billing"),
    _service("codex", "ChatGPT and Codex", "Work tools", "Building the app", "https://chatgpt.com/#settings/Subscription"),
    _service("imagineart", "ImagineArt", "Work tools", "Image generation", "https://www.imagine.art"),
]
SERVICE_IDS = {service["id"] for service in SERVICES}


# --- Months ---------------------------------------------------------------

def today() -> date:
    return datetime.now(timezone.utc).date()


def month_key(day: date) -> str:
    return f"{day:%Y-%m}"


def recent_months(day: date, count: int = HISTORY_MONTHS) -> list[str]:
    index = day.year * 12 + day.month - 1
    return [f"{value // 12}-{value % 12 + 1:02d}" for value in range(index - count + 1, index + 1)]


def month_bounds(month: str) -> tuple[date, date]:
    year, number = map(int, month.split("-"))
    return date(year, number, 1), date(year, number, calendar.monthrange(year, number)[1])


# --- Storage --------------------------------------------------------------

def init_spending_db() -> None:
    with tracking.engine.begin() as db:
        db.execute(text(
            """
            CREATE TABLE IF NOT EXISTS spending_entries (
                id TEXT PRIMARY KEY,
                service TEXT NOT NULL,
                amount_cents BIGINT NOT NULL,
                cadence TEXT NOT NULL,
                first_month TEXT NOT NULL,
                last_month TEXT,
                note TEXT,
                created_at TEXT NOT NULL
            )
            """
        ))
        # Some services only report the current month, so every reading is kept.
        db.execute(text(
            """
            CREATE TABLE IF NOT EXISTS spending_readings (
                service TEXT NOT NULL,
                month TEXT NOT NULL,
                amount_usd DOUBLE PRECISION NOT NULL,
                read_at TEXT NOT NULL,
                PRIMARY KEY (service, month)
            )
            """
        ))


class SpendingEntryCreate(BaseModel):
    service: str = Field(min_length=1, max_length=60)
    amount: float = Field(ge=0, le=100_000, allow_inf_nan=False)
    cadence: Literal["monthly", "yearly", "once"]
    first_month: str = Field(pattern=MONTH_PATTERN)
    note: str = Field(default="", max_length=200)

    @field_validator("service", "note")
    @classmethod
    def trim(cls, value: str) -> str:
        return value.strip()

    @field_validator("service")
    @classmethod
    def named(cls, value: str) -> str:
        if not value:
            raise ValueError("Name the service.")
        return value


def list_entries() -> list[dict[str, Any]]:
    with tracking.engine.begin() as db:
        rows = db.execute(text("SELECT * FROM spending_entries ORDER BY first_month DESC, created_at DESC")).mappings().fetchall()
    return [{**{key: row[key] for key in ("id", "service", "cadence", "first_month", "last_month", "note")}, "amount": row["amount_cents"] / 100} for row in rows]


def create_entry(payload: SpendingEntryCreate) -> str:
    entry_id = str(uuid.uuid4())
    with tracking.engine.begin() as db:
        db.execute(
            text(
                """
                INSERT INTO spending_entries (id, service, amount_cents, cadence, first_month, note, created_at)
                VALUES (:id, :service, :amount_cents, :cadence, :first_month, :note, :created_at)
                """
            ),
            {
                "id": entry_id, "service": payload.service, "amount_cents": round(payload.amount * 100),
                "cadence": payload.cadence, "first_month": payload.first_month,
                "note": payload.note or None, "created_at": tracking.now_iso(),
            },
        )
    return entry_id


def end_entry(entry_id: str, last_month: str) -> bool:
    with tracking.engine.begin() as db:
        return bool(db.execute(
            text("UPDATE spending_entries SET last_month = :month WHERE id = :id AND cadence <> 'once'"),
            {"month": last_month, "id": entry_id},
        ).rowcount)


def delete_entry(entry_id: str) -> bool:
    with tracking.engine.begin() as db:
        return bool(db.execute(text("DELETE FROM spending_entries WHERE id = :id"), {"id": entry_id}).rowcount)


def load_readings() -> dict[str, dict[str, dict[str, Any]]]:
    with tracking.engine.begin() as db:
        rows = db.execute(text("SELECT service, month, amount_usd, read_at FROM spending_readings")).mappings().fetchall()
    readings: dict[str, dict[str, dict[str, Any]]] = {}
    for row in rows:
        readings.setdefault(row["service"], {})[row["month"]] = {"amount": float(row["amount_usd"]), "read_at": row["read_at"]}
    return readings


def save_readings(service: str, amounts: dict[str, float]) -> None:
    with tracking.engine.begin() as db:
        for month, amount in amounts.items():
            db.execute(
                text(
                    """
                    INSERT INTO spending_readings (service, month, amount_usd, read_at)
                    VALUES (:service, :month, :amount, :read_at)
                    ON CONFLICT (service, month) DO UPDATE SET amount_usd = excluded.amount_usd, read_at = excluded.read_at
                    """
                ),
                {"service": service, "month": month, "amount": amount, "read_at": tracking.now_iso()},
            )


def entry_amount(entry: dict[str, Any], month: str) -> float | None:
    """What a typed amount adds to one month. Yearly bills are spread evenly."""
    if entry["cadence"] == "once":
        return entry["amount"] if entry["first_month"] == month else None
    if month < entry["first_month"] or (entry["last_month"] and month > entry["last_month"]):
        return None
    return entry["amount"] / 12 if entry["cadence"] == "yearly" else entry["amount"]


# --- Live billing ---------------------------------------------------------

def _get(client: httpx.Client, url: str, **kwargs: Any) -> dict[str, Any]:
    try:
        response = client.get(url, **kwargs)
    except httpx.HTTPError as error:
        raise BillingError("The service did not answer. Try again later.") from error
    if response.status_code in (400, 401, 403):
        raise BillingError("The billing key was refused. Check the key and its permission.")
    if response.status_code >= 400:
        raise BillingError(f"The service answered with error {response.status_code}.")
    try:
        body = response.json()
    except ValueError as error:
        raise BillingError("The service sent an answer that could not be read.") from error
    if not isinstance(body, dict):
        raise BillingError("The service sent an answer that could not be read.")
    return body


def _money(value: Any) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    try:
        amount = float(value)
    except (TypeError, ValueError):
        return None
    return amount if math.isfinite(amount) else None


def _require_usd(currency: Any) -> None:
    if currency and str(currency).upper() != "USD":
        raise BillingError(f"This bill is in {str(currency).upper()}, so type the dollar amount instead.")


# Each reader gets a client and the months it must fill (the current one last).
Reader = Callable[[httpx.Client, list[str]], dict[str, Any]]


def read_cloudflare(client: httpx.Client, months: list[str]) -> dict[str, Any]:
    headers = {"Authorization": f"Bearer {os.environ['CLOUDFLARE_BILLING_TOKEN'].strip()}"}
    account = os.getenv("CLOUDFLARE_ACCOUNT_ID", "").strip()
    if not account:
        accounts = _get(client, "https://api.cloudflare.com/client/v4/accounts", headers=headers).get("result") or []
        if len(accounts) != 1:
            raise BillingError("Add CLOUDFLARE_ACCOUNT_ID in Render so the right account is read.")
        account = accounts[0]["id"]
    base = f"https://api.cloudflare.com/client/v4/accounts/{account}"

    amounts: dict[str, float] = {}
    for month in months:
        first, last = month_bounds(month)
        rows = _get(client, f"{base}/billable/usage", headers=headers, params={
            "from": first.isoformat(), "to": min(last, today()).isoformat(),
        }).get("result") or []
        total = 0.0
        for row in rows:
            _require_usd(row.get("BillingCurrency"))
            cost = next((value for value in (_money(row.get(field)) for field in ("BilledCost", "ContractedCost", "EffectiveCost")) if value is not None), None)
            if cost is None:
                if _money(row.get("ConsumedQuantity")):
                    # Never show usage without a price as if it were free.
                    raise BillingError("Cloudflare reported usage without prices. Type in the bill instead.")
                continue
            total += cost
        amounts[month] = total

    note = "Usage charges so far"
    try:
        plans = _get(client, f"{base}/subscriptions", headers=headers).get("result") or []
        periods = {"weekly": 52 / 12, "monthly": 1, "quarterly": 1 / 3, "yearly": 1 / 12}
        fixed = sum(
            (_money(plan.get("price")) or 0) * periods.get(plan.get("frequency"), 1)
            for plan in plans if plan.get("state") in ("Paid", "Provisioned", "AwaitingPayment")
        )
        amounts[months[-1]] += fixed
        note += f", including ${fixed:.2f} in fixed plans" if fixed else ""
    except BillingError:
        note += ". Fixed plans could not be read"
    return {"months": amounts, "note": f"{note}. Cloudflare bills on the 12th, so a bill covers parts of two months."}


def read_openrouter(client: httpx.Client, months: list[str]) -> dict[str, Any]:
    headers = {"Authorization": f"Bearer {os.environ['OPENROUTER_API_KEY'].strip()}"}
    used = _money((_get(client, "https://openrouter.ai/api/v1/key", headers=headers).get("data") or {}).get("usage_monthly"))
    if used is None:
        raise BillingError("The service sent an answer that could not be read.")
    note = "Prepaid credit used by the app's key"
    try:
        credits = _get(client, "https://openrouter.ai/api/v1/credits", headers=headers).get("data") or {}
        bought, spent = _money(credits.get("total_credits")), _money(credits.get("total_usage"))
        if bought is not None and spent is not None:
            note += f". ${max(0.0, bought - spent):.2f} of credit left"
    except BillingError:
        pass
    return {"months": {months[-1]: used}, "note": f"{note}."}


def read_openai(client: httpx.Client, months: list[str]) -> dict[str, Any]:
    start = datetime.combine(month_bounds(months[0])[0], datetime.min.time(), timezone.utc)
    params: dict[str, Any] = {"start_time": int(start.timestamp()), "limit": 180}
    headers = {"Authorization": f"Bearer {os.environ['OPENAI_ADMIN_KEY'].strip()}"}
    amounts = dict.fromkeys(months, 0.0)
    for _ in range(10):
        body = _get(client, "https://api.openai.com/v1/organization/costs", headers=headers, params=params)
        for bucket in body.get("data") or []:
            month = month_key(datetime.fromtimestamp(bucket["start_time"], timezone.utc).date())
            for result in bucket.get("results") or []:
                amount = result.get("amount") or {}
                _require_usd(amount.get("currency"))
                if month in amounts:
                    amounts[month] += _money(amount.get("value")) or 0
        if not body.get("has_more"):
            return {"months": amounts, "note": "API charges so far. ChatGPT is separate."}
        params = {**params, "page": body["next_page"]}
    raise BillingError("The service sent more pages than expected.")


def read_elevenlabs(client: httpx.Client, months: list[str]) -> dict[str, Any]:
    key = (os.getenv("ELEVENLABS_BILLING_KEY") or "").strip()
    plan = _get(client, "https://api.elevenlabs.io/v1/user/subscription", headers={"xi-api-key": key})
    tier = str(plan.get("tier") or "current").replace("_", " ").capitalize()
    if plan.get("status") in ("free", "free_disabled"):
        return {"months": {months[-1]: 0.0}, "note": "On the free plan."}
    cents = _money((plan.get("next_invoice") or {}).get("amount_due_cents"))
    if cents is None:
        raise BillingError("ElevenLabs shows no upcoming bill. Type in the amount instead.")
    _require_usd(plan.get("currency"))
    spread = {"3_month_period": 3, "6_month_period": 6, "annual_period": 12}.get(plan.get("billing_period"), 1)
    return {"months": {months[-1]: cents / 100 / spread}, "note": f"{tier} plan, from the next bill."}


LIVE: dict[str, tuple[str, Reader]] = {
    "cloudflare": ("CLOUDFLARE_BILLING_TOKEN", read_cloudflare),
    "openrouter": ("OPENROUTER_API_KEY", read_openrouter),
    "openai": ("OPENAI_ADMIN_KEY", read_openai),
    "elevenlabs": ("ELEVENLABS_BILLING_KEY", read_elevenlabs),
}

_cache: dict[str, tuple[float, str, dict[str, Any]]] = {}
_cache_lock = threading.Lock()


def read_live(service: str, months: list[str], readings: dict[str, dict[str, Any]]) -> dict[str, Any]:
    variable, reader = LIVE[service]
    if not os.getenv(variable, "").strip():
        return {"status": "not_connected"}
    # A month read after it ended will not change; only ask for the rest.
    needed = [
        month for month in months
        if month == months[-1] or month not in readings
        or readings[month]["read_at"][:10] <= (month_bounds(month)[1] + timedelta(days=2)).isoformat()
    ]
    try:
        with httpx.Client(timeout=HTTP_TIMEOUT) as client:
            return {"status": "live", **reader(client, needed)}
    except BillingError as error:
        return {"status": "error", "error": str(error)}
    except Exception as error:  # One changed API must not hide every other cost.
        print(f"Spending: {service} could not be read: {type(error).__name__}")
        return {"status": "error", "error": "The service sent an answer that could not be read."}


def live_results(months: list[str], readings: dict[str, Any], refresh: bool) -> dict[str, dict[str, Any]]:
    with _cache_lock:
        results = {
            service: cached[2] for service, cached in _cache.items()
            if not refresh and cached[1] == months[-1] and time.monotonic() - cached[0] < CACHE_SECONDS
        }
        waiting = [service for service in LIVE if service not in results]
        with ThreadPoolExecutor(max_workers=len(LIVE)) as pool:
            fresh = dict(zip(waiting, pool.map(lambda service: read_live(service, months, readings.get(service, {})), waiting)))
        for service, result in fresh.items():
            if result["status"] == "live":
                save_readings(service, result["months"])
                _cache[service] = (time.monotonic(), months[-1], result)
        return results | fresh


# --- Report ---------------------------------------------------------------

def spending_report(refresh: bool = False) -> dict[str, Any]:
    months = recent_months(today())
    current, previous = months[-1], months[-2]
    live = live_results(months, load_readings(), refresh)
    readings = load_readings()
    entries = list_entries()
    custom = sorted({entry["service"] for entry in entries} - SERVICE_IDS, key=str.lower)
    catalog = SERVICES + [_service(name, name, "Added by you", "", "") for name in custom]

    services, alerts = [], []
    for item in catalog:
        own = [entry for entry in entries if entry["service"] == item["id"]]
        feed = live.get(item["id"], {"status": "not_available"})
        saved = readings.get(item["id"], {})
        amounts: dict[str, float | None] = {}
        sources: dict[str, str] = {}
        for month in months:
            typed = [value for value in (entry_amount(entry, month) for entry in own) if value is not None]
            if feed["status"] == "live" and month in feed["months"]:
                amount, source = feed["months"][month], "live"
            elif month in saved:
                amount, source = saved[month]["amount"], "saved"
            elif typed:
                amount, source = sum(typed), "typed"
            elif "estimate" in item and month >= item["estimate_from"]:
                amount, source = item["estimate"], "estimate"
            else:
                amount, source = None, "missing"
            amounts[month] = None if amount is None else round(amount, 2)
            sources[month] = source

        notes = {"live": feed.get("note"), "estimate": item.get("estimate_note")}
        services.append({
            **{key: item[key] for key in ("id", "name", "group", "purpose", "billing_url")},
            "months": amounts,
            "source": sources[current],
            "sources": sources,
            "note": notes.get(sources[current]),
            "error": feed.get("error"),
            "connect_variable": LIVE[item["id"]][0] if feed["status"] == "not_connected" else None,
            "entries": own,
        })

        now, before = amounts[current], amounts[previous]
        if feed["status"] == "error":
            alerts.append({"service": item["name"], "kind": "error", "message": feed["error"]})
        if now is not None and before is not None and now - before >= 1 and now >= before * 1.25:
            alerts.append({
                "service": item["name"], "kind": "increase",
                "message": f"${now:,.2f} this month, up from ${before:,.2f} last month.",
            })

    def total(month: str) -> float | None:
        known = [service["months"][month] for service in services if service["months"][month] is not None]
        return round(sum(known), 2) if known else None

    return {
        "generated_at": tracking.now_iso(),
        "months": months,
        "totals": {month: total(month) for month in months},
        "known": {month: sum(service["months"][month] is not None for service in services) for month in months},
        "services": services,
        "alerts": alerts,
    }


# The /api/admin prefix keeps these routes behind the operator key (api_auth.py).

@router.get("")
def read_spending(refresh: bool = False) -> dict[str, Any]:
    return spending_report(refresh)


@router.post("/entries", status_code=201)
def add_spending_entry(payload: SpendingEntryCreate) -> dict[str, str]:
    return {"id": create_entry(payload)}


@router.post("/entries/{entry_id}/end")
def end_spending_entry(entry_id: str) -> dict[str, bool]:
    if not end_entry(entry_id, month_key(today())):
        raise HTTPException(status_code=404, detail="Entry not found")
    return {"ended": True}


@router.delete("/entries/{entry_id}")
def remove_spending_entry(entry_id: str) -> dict[str, bool]:
    if not delete_entry(entry_id):
        raise HTTPException(status_code=404, detail="Entry not found")
    return {"deleted": True}
