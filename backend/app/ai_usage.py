"""Keeps the per-learner AI limits across restarts (2026-12-31).

Postpaid providers do not stop at an empty balance, so the limits have to hold. The one server
process counts in memory; this table only gives it back the last day after a restart. It holds an
account id, which limit it counts for and a time: never a question, a reply or a recording.
"""
from __future__ import annotations

import logging
import time
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import text

from . import tracking

DAY_SECONDS = 86400
logger = logging.getLogger("ai_usage")
# One writer keeps the order and keeps a remote database from holding up a reply that is streaming.
_writer = ThreadPoolExecutor(max_workers=1, thread_name_prefix="ai-usage")


def recent(kind: str, since: float, user_id: str | None = None) -> list[tuple[str, float]]:
    """The uses still inside the window, oldest first."""
    with tracking.engine.connect() as db:
        rows = db.execute(text("""SELECT user_id,used_at FROM ai_usage WHERE kind=:kind AND used_at>=:since
            AND (:everyone=1 OR user_id=:id) ORDER BY used_at"""),
                          {"kind": kind, "since": since, "everyone": int(user_id is None), "id": user_id or ""}).all()
    return [(row[0], row[1]) for row in rows]


def _write(engine, rows: list[dict]) -> None:
    try:
        with engine.begin() as db:
            db.execute(text("INSERT INTO ai_usage (user_id,kind,used_at) VALUES (:id,:kind,:at)"), rows)
            # Every write forgets what is older than a day, for every learner.
            db.execute(text("DELETE FROM ai_usage WHERE used_at<:limit"), {"limit": time.time() - DAY_SECONDS})
    except Exception as error:  # noqa: BLE001 - the count in memory still holds until a restart
        logger.warning("ai usage was not saved: %s", type(error).__name__)


def record(kind: str, user_id: str, at: float, amount: int = 1) -> None:
    engine, rows = tracking.engine, [{"id": user_id, "kind": kind, "at": at}] * amount
    if engine.dialect.name == "sqlite":  # Local runs and tests share one connection: no second thread.
        _write(engine, rows)
    else:
        _writer.submit(_write, engine, rows)
