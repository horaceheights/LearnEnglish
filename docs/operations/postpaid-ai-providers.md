# Postpaid AI providers

OpenRouter is prepaid: an empty balance stops the tutor, coach, transcription and dictation together. These connections run the same features on services that bill after use (user decision 2026-12-31). **Everything is off by default and learners stay on OpenRouter** until a switch below is set. Code: `backend/app/ai_providers.py`.

| Feature | Switch | Value that turns it on |
|---|---|---|
| Tutor text (and Liam's review, if it returns) | `AI_TUTOR_PROVIDER` | `azure` |
| End-of-lesson coach text | `AI_COACH_PROVIDER` | `azure` |
| Spoken questions to text | `AI_TRANSCRIPTION_PROVIDER` | `azure` |
| Tutor voice | `AI_SPEECH_PROVIDER` | `google` |
| Dictation photo reading | `AI_DICTATION_PROVIDER` | `google` |

Remove a switch, or set it to `openrouter`, to go back. A switch with a missing setting or a spelling mistake also stays on OpenRouter and logs a warning. After a request is sent there is no retry and no fallback, as before. `LESSON_TUTOR_ENABLED=false` still stops everything here. Neo's calls (ElevenLabs, Simli) and the coach's ElevenLabs voice are separate and unchanged.

Keys go only in the Render service's environment. Never paste them in a chat, a commit or a screenshot.

## Set up Azure

GPT-4.1 and GPT-4.1 mini are closed to subscriptions that never deployed them, and Azure retires both on 2027-04-14. Azure names **GPT-6 Luna** as the replacement for GPT-4.1 mini on Global deployments.

1. In the [Azure portal](https://portal.azure.com), choose **Create a resource**, search for **Azure OpenAI** and create it in your pay-as-you-go subscription. Region: **East US 2** offers both models below. Pricing tier: Standard.
2. Open the resource in [Microsoft Foundry](https://ai.azure.com) and deploy two base models with deployment type **Global Standard**:
   - `gpt-6-luna`, for the tutor and the coach. If Azure asks for a quota request, send it; some subscriptions need one for GPT-6.
   - `gpt-4o-mini-transcribe`, version **2025-12-15**, for transcription. It retires on 2027-06-15; `gpt-transcribe` is the newer choice and also needs `AZURE_OPENAI_TRANSCRIPTION_API_VERSION` checked.
3. Back in the Azure portal, open the resource's **Keys and Endpoint** page.
4. In Render, open the service, then **Environment**, and add:

| Variable | Value |
|---|---|
| `AZURE_OPENAI_ENDPOINT` | The endpoint, such as `https://NAME.openai.azure.com` |
| `AZURE_OPENAI_API_KEY` | Key 1 |
| `AZURE_OPENAI_TUTOR_DEPLOYMENT` | The name you gave the GPT-6 Luna deployment |
| `AZURE_OPENAI_COACH_DEPLOYMENT` | The same name |
| `AZURE_OPENAI_TRANSCRIPTION_DEPLOYMENT` | The name you gave the transcription deployment |

`AZURE_OPENAI_REASONING_EFFORT` defaults to `none`, the quickest answer. Use `off` only for a model without reasoning, such as GPT-4.1.

5. In **Cost Management**, create a monthly budget with alerts at 50%, 80% and 100%. Azure budgets warn; they do not stop usage.

## Set up Google Cloud

Use the account whose **How you pay** page says *Postpay - Google Cloud Services*. The AI Studio key (`GEMINI_API_KEY`) is prepaid and is not used here.

1. In the [Google Cloud console](https://console.cloud.google.com), pick or create a project linked to that billing account. Note its **project ID**.
2. In **APIs & Services**, enable `aiplatform.googleapis.com` (Agent Platform, formerly Vertex AI).
3. In **IAM & Admin > Service accounts**, create `neoglot-ai` with only the role **Agent Platform User** (`roles/aiplatform.user`; the console may still say Vertex AI User).
4. Open it, then **Keys > Add key > Create new key > JSON**. If an organization policy blocks this, stop and ask; do not weaken the policy.
5. In Render, add:

| Variable | Value |
|---|---|
| `GOOGLE_CLOUD_PROJECT` | The project ID |
| `GOOGLE_CLOUD_SERVICE_ACCOUNT_JSON` | The whole content of the JSON file |
| `GOOGLE_CLOUD_LOCATION` | Leave out for `global`. `us` may start the voice sooner; the text model costs about 10% more there |

Then delete the downloaded file.

6. In **Billing > Budgets & caps**, create a budget for this project and the Agent Platform service with **Spend cap enforcement**. It pauses the service at the limit until the next month, with some delay, so the tutor voice and dictation would stop too. Set it well above normal use, with alerts below it.

## Test before any learner uses it

In the Render service's **Shell**, run:

```
python -m app.ai_check
```

It ignores the switches, sends one tiny paid request to each connection and prints OK, FAILED or NOT SET with timings, never a key. Then, before switching a feature on:

- **Tutor and coach:** compare real replies with the current model in every help language. GPT-6 Luna is a different model.
- **Transcription:** short questions that mix the help language and the course language, from Android, iPhone and Firefox.
- **Voice:** a bilingual listen to Sulafat. On Google Cloud the delivery notes travel in their own field, so confirm they are not read aloud.
- **Dictation:** real handwriting, right and wrong. Google Cloud does not offer the minimal thinking used today; it runs at `LOW`, so check time and cost.

Switch one feature at a time in Render and watch its log lines `ai_providers`, `lesson_tutor` and `lesson_dictation`.

## Data

Azure and Google state that they do not train their models on this data without permission; both may keep flagged or sampled prompts to detect abuse, and Google caches requests for up to 24 hours by default. No name, email or account id is sent. The privacy page already names both.

## Sources

[Azure API versions](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle), [Azure retirements](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule), [Azure transcription](https://learn.microsoft.com/en-us/azure/foundry/openai/reference-preview), [Azure data](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy), [Gemini voice on Google Cloud](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/text-to-speech/overview), [Gemini 3.8 Flash](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/3-8-flash), [Google data](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/data-governance), [Google spend caps](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps). Read 2026-12-31.
