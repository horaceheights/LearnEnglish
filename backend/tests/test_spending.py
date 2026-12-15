import os
import unittest
from datetime import date
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from backend.app import main, spending, tracking

KEYS = {variable: "" for variable, _ in spending.LIVE.values()} | {"CLOUDFLARE_ACCOUNT_ID": ""}


class SpendingTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        self.addCleanup(self.engine.dispose)
        self.replies = {}
        self.requests = []
        for patcher in (
            patch.object(tracking, "engine", self.engine),
            patch.object(spending, "today", lambda: date(2026, 12, 15)),
            patch.dict(os.environ, KEYS),
            patch.object(spending.httpx, "Client", self.client),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        spending._cache.clear()
        spending.init_spending_db()

    real_client = staticmethod(httpx.Client)

    def client(self, **kwargs):
        def handle(request):
            self.requests.append(request)
            for part, reply in self.replies.items():
                if part in str(request.url):
                    reply = reply(request) if callable(reply) else reply
                    return reply if isinstance(reply, httpx.Response) else httpx.Response(200, json=reply)
            return httpx.Response(404, json={})
        return self.real_client(transport=httpx.MockTransport(handle), **kwargs)

    def service(self, name, refresh=False):
        return next(s for s in spending.spending_report(refresh)["services"] if s["id"] == name)

    def add(self, **values):
        return spending.create_entry(spending.SpendingEntryCreate(**{"cadence": "monthly", "first_month": "2026-11", **values}))

    def test_unknown_costs_are_missing_not_zero(self):
        report = spending.spending_report()
        vercel = next(s for s in report["services"] if s["id"] == "vercel")
        self.assertEqual(("missing", None), (vercel["source"], vercel["months"]["2026-12"]))
        self.assertIsNone(report["totals"]["2026-11"])
        self.assertEqual(25.25, report["totals"]["2026-12"])
        self.assertEqual(2, report["known"]["2026-12"])
        self.assertEqual([], self.requests)

    def test_typed_amounts_follow_their_schedule(self):
        monthly = self.add(service="vercel", amount=20)
        self.add(service="apple", amount=99, cadence="yearly")
        self.add(service="Notion", amount=7.5, cadence="once", first_month="2026-12")
        self.assertEqual([None, 20, 20], list(self.service("vercel")["months"].values())[-3:])
        self.assertEqual(8.25, self.service("apple")["months"]["2026-12"])
        self.assertEqual((None, 7.5), tuple(self.service("Notion")["months"].values())[-2:])
        with patch.object(spending, "today", lambda: date(2027, 1, 3)):
            self.assertEqual(20, self.service("vercel")["months"]["2027-01"])
        self.assertTrue(spending.end_entry(monthly, "2026-12"))
        with patch.object(spending, "today", lambda: date(2027, 1, 3)):
            self.assertIsNone(self.service("vercel")["months"]["2027-01"])
        self.assertTrue(spending.delete_entry(monthly))
        self.assertEqual("missing", self.service("vercel")["source"])

    def cloudflare(self, request):
        first = request.url.params["from"]
        costs = {"2026-12-01": [0, 4.0, 2.5], "2026-11-01": [1.0]}.get(first, [])
        return {"result": [{"BilledCost": cost, "BillingCurrency": "USD", "ConsumedQuantity": 5} for cost in costs]}

    def test_cloudflare_reads_each_month_once_and_flags_the_increase(self):
        self.replies = {"/billable/usage": self.cloudflare, "/subscriptions": {"result": [
            {"price": 60, "frequency": "yearly", "state": "Paid"}, {"price": 99, "frequency": "monthly", "state": "Cancelled"},
        ]}, "/accounts": {"result": [{"id": "abc"}]}}
        with patch.dict(os.environ, {"CLOUDFLARE_BILLING_TOKEN": "t"}):
            self.add(service="cloudflare", amount=500)
            report = spending.spending_report()
            cloudflare = report["services"][0]
            self.assertEqual("live", cloudflare["source"])
            self.assertEqual((1.0, 11.5), (cloudflare["months"]["2026-11"], cloudflare["months"]["2026-12"]))
            self.assertIn(("Cloudflare", "increase"), [(a["service"], a["kind"]) for a in report["alerts"]])
            usage = [r for r in self.requests if "/billable/usage" in str(r.url)]
            self.assertEqual(6, len(usage))
            self.assertEqual("2026-12-15", usage[-1].url.params["to"])
            spending.spending_report()
            self.assertEqual(8, len(self.requests), "a second view uses the cache")
            spending.spending_report(refresh=True)
            usage = [r for r in self.requests if "/billable/usage" in str(r.url)]
            self.assertEqual("2026-12-01", usage[-1].url.params["from"])

    def test_usage_without_a_price_is_an_error_not_free(self):
        self.replies = {"/billable/usage": {"result": [{"BilledCost": None, "ConsumedQuantity": 17_000_000}]}}
        with patch.dict(os.environ, {"CLOUDFLARE_BILLING_TOKEN": "t", "CLOUDFLARE_ACCOUNT_ID": "abc"}):
            report = spending.spending_report()
        self.assertEqual("missing", report["services"][0]["source"])
        self.assertIn("without prices", report["services"][0]["error"])
        self.assertEqual("error", report["alerts"][0]["kind"])

    def test_other_services(self):
        self.replies = {
            "/api/v1/key": {"data": {"usage_monthly": 0.76}},
            "/api/v1/credits": {"data": {"total_credits": 10, "total_usage": 4.67}},
            "page=p2": {"data": [{"start_time": 1796083200, "results": [{"amount": {"value": 2, "currency": "usd"}}]}], "has_more": False},
            "/organization/costs": {"data": [{"start_time": 1793491200, "results": [{"amount": {"value": 1.5, "currency": "usd"}}]}], "has_more": True, "next_page": "p2"},
            "/user/subscription": {"tier": "creator", "status": "active", "currency": "usd", "billing_period": "monthly_period", "next_invoice": {"amount_due_cents": 2200}},
        }
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "a", "OPENAI_ADMIN_KEY": "b", "ELEVENLABS_BILLING_KEY": "c"}):
            openrouter, openai, elevenlabs = (self.service(name) for name in ("openrouter", "openai", "elevenlabs"))
        self.assertEqual(0.76, openrouter["months"]["2026-12"])
        self.assertIn("$5.33 of credit left", openrouter["note"])
        self.assertEqual((1.5, 2), (openai["months"]["2026-11"], openai["months"]["2026-12"]))
        self.assertEqual(22, elevenlabs["months"]["2026-12"])

    def test_a_failed_service_keeps_its_last_reading_and_hides_the_key(self):
        self.replies = {"/api/v1/key": {"data": {"usage_monthly": 3}}}
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "secret-key"}):
            self.service("openrouter")
            self.replies = {"openrouter": httpx.Response(401, json={"error": "secret-key"})}
            report = spending.spending_report(refresh=True)
        row = next(s for s in report["services"] if s["id"] == "openrouter")
        self.assertEqual(("saved", 3), (row["source"], row["months"]["2026-12"]))
        self.assertIn("refused", row["error"])
        self.assertNotIn("secret-key", str(report))

    def test_routes_need_the_operator_key(self):
        client = TestClient(main.app)
        body = {"service": "vercel", "amount": 20, "cadence": "monthly", "first_month": "2026-12"}
        with patch.object(main, "APP_API_KEY", "app"), patch.object(main, "ADMIN_API_KEY", "admin"):
            app_key, admin = {"X-App-Key": "app"}, {"X-Admin-Key": "admin"}
            self.assertEqual(401, client.get("/api/admin/spending", headers=app_key).status_code)
            self.assertEqual(401, client.post("/api/admin/spending/entries", json=body, headers=app_key).status_code)
            self.assertEqual([], spending.list_entries())
            entry = client.post("/api/admin/spending/entries", json=body, headers=admin)
            self.assertEqual(201, entry.status_code)
            self.assertEqual(200, client.get("/api/admin/spending", headers=admin).status_code)
            for bad in ({"amount": -1}, {"first_month": "2026-13"}, {"cadence": "daily"}, {"service": "  "}):
                self.assertEqual(422, client.post("/api/admin/spending/entries", json={**body, **bad}, headers=admin).status_code)
            url = f"/api/admin/spending/entries/{entry.json()['id']}"
            self.assertEqual(200, client.post(f"{url}/end", headers=admin).status_code)
            self.assertEqual(200, client.delete(url, headers=admin).status_code)
            self.assertEqual(404, client.delete(url, headers=admin).status_code)


if __name__ == "__main__":
    unittest.main()
