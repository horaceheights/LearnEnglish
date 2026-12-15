# Admin spending tab

`/admin#spending` shows what each service costs by month. The backend builds it in `backend/app/spending.py`; `/api/admin/spending` needs the operator key like every admin route.

## Where amounts come from

In this order, per service and month: the live billing API, the last saved reading, an amount typed in on the page, an estimate in `SERVICES`. With none of them the amount is unknown and is left out of the total.

Live bills are read when the tab opens and cached for 15 minutes. Every reading is saved in `spending_readings`, because some services only report the current month. Typed amounts live in `spending_entries`.

## Billing keys

Set these in the Render service's environment. Use read-only keys. A missing key leaves the service to typed amounts.

| Variable | Service | Permission |
|---|---|---|
| `CLOUDFLARE_BILLING_TOKEN` | Cloudflare | Account, Billing, Read |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare | Only if the token cannot list its account |
| `OPENAI_ADMIN_KEY` | OpenAI API | Admin key limited to usage read |
| `ELEVENLABS_BILLING_KEY` | ElevenLabs | User, Read |
| `OPENROUTER_API_KEY` | OpenRouter | Already set; reports this key's use |

Render, Vercel, Neon and the rest have no reader here. Update the Render estimate in `SERVICES` when its plan changes.

Cloudflare marks its billable usage API as alpha. If it returns usage without prices, the tab reports an error instead of showing $0.
