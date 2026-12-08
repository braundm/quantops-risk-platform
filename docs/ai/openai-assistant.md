# Tangwesta risk assistant

The assistant lives on `/evidence` and is linked from the portfolio workspace.
It answers independent English questions about the synthetic demo portfolio. It can
explain historical VaR, Expected Shortfall, concentration, and data quality; it
does not upload imported broker reports, execute orders, forecast prices or give
buy/sell recommendations. Calculations remain deterministic. Responses are
validated against the evidence and display their supporting citations.

## Enable OpenAI

Copy `.env.example` to `.env` in the repository root, or set these values as
private environment variables on the API server:

```dotenv
QUANTOPS_AI_PROVIDER=openai
QUANTOPS_EXTERNAL_LLM_API_KEY=
QUANTOPS_OPENAI_MODEL=gpt-4.1-mini
QUANTOPS_DEMO_API_TOKEN=
```

Set the API key and a **different, random** QuantOps access token of at least
16 characters, then restart the API from the repository root (or recreate the
Compose API container with `docker compose up -d --force-recreate api`).
Enter only the **QuantOps access token** in the assistant's access-token control.
Never put the OpenAI key into the browser, a `VITE_*` variable, or Git.

The optional `VITE_TANGWESTA_STATIC_DEMO=1` build is a frontend-only preview.
It seeds a browser-local synthetic `admin / admin` profile, not a server
identity, and disables imports and the live assistant. Do not configure this
flag for a deployment intended to connect to the API.

Without a key, with the public demo token, or with
`QUANTOPS_AI_PROVIDER=deterministic`, the assistant remains usable with local
deterministic answers. A timeout or invalid external answer also falls back
locally. The displayed mode distinguishes an OpenAI answer from a deterministic
answer. The browser does not persist the token or conversation.

When enabled, the server sends the question and relevant synthetic evidence to
`https://api.openai.com/v1/chat/completions`. Use a project-scoped key and configure
your OpenAI project spending limits. Do not send sensitive material in questions.
