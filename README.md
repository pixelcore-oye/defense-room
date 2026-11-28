# Defence Room

Defence Room helps final-year students prepare for a project defence. Students share a report, answer eight questions from three examiner perspectives, and receive a readiness report with revision topics.

## How it works

1. Sign in or continue as a guest.
2. Add a project PDF or choose the built-in sample report, then provide the project title, institution, and department.
3. The live examiner asks eight report-based questions, with one follow-up when an answer needs more support.
4. A final model call creates the readiness report and revision suggestions.

The sample project only fills the upload form. It follows the same live interview and scoring flow as any other project.

## Architecture

- Vite and React provide a hash-routed single-page app.
- Supabase Auth supports optional accounts; guest sessions remain available.
- Supabase Edge Functions create sessions, submit interview turns, and reload reports. Supabase Postgres stores sessions and messages; Storage holds project PDFs.
- A shared Edge Function helper calls OpenRouter Chat Completions, validates JSON, and tries the configured free-model chain in order.
- PDF text is extracted in the browser and limited to about 30,000 characters before it is sent for examination.

## Tech stack

Vite, React, TypeScript, Supabase (Auth, Postgres, Storage, Edge Functions), OpenRouter Chat Completions, PDF.js, and Lucide icons.

## Run locally

```sh
npm install
cp .env.example .env.local
npm run dev
```

Build the production app with `npm run build`.

## Environment variables

Browser-safe values belong in `.env.local`. OpenRouter credentials belong only in Supabase Edge Function secrets.

| Variable | Location | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Vite | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Vite | Browser-safe Supabase publishable key |
| `VITE_ENABLE_GOOGLE` | Vite | Render Google sign-in only when `true` |
| `OPENROUTER_API_KEY` | Edge Function secrets | Required OpenRouter API credential |
| `OPENROUTER_MODEL` | Edge Function secrets | Optional first free model override |
| `OPENROUTER_FALLBACK_MODELS` | Edge Function secrets | Optional comma-separated free model fallbacks |
| `APP_URL` | Edge Function secrets | Optional app URL sent in the OpenRouter `HTTP-Referer` header |

When model variables are unset, the helper tries `google/gemma-4-31b-it:free`, `nvidia/nemotron-3-ultra-550b-a55b:free`, `baidu/ernie-5.5-flash-preview:free`, `google/gemma-4-26b-a4b-it:free`, and `openrouter/free` in order. Only free models are accepted, excluding classifier models. Never put OpenRouter credentials or Supabase service-role keys in Vite variables or source control.

## Roadmap

- Project tutor
- Computer-based tests
- Voice practice
- Supervisor dashboard

## Team

Built for Campus Build 2026.
