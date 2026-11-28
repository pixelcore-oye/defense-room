# Defence Room

Defence Room helps final-year students practise a project defence before the real panel. Students provide their report, answer questions from three examiner perspectives, and receive a readiness scorecard with focused revision topics.

## How it works

1. Sign in or continue as a guest.
2. Add a project PDF or choose the built-in sample report, then enter the project title, institution, and department.
3. The live examiner asks eight report-based questions, with one follow-up when an answer needs more support.
4. A final NVIDIA model call produces the readiness report and revision suggestions.

The sample project only fills the upload form. It uses the same live interview and scoring flow as any other project.

## Architecture

- Vite and React provide a hash-routed single-page app.
- Supabase Auth supports optional accounts; guest sessions remain available.
- Supabase Edge Functions create sessions, submit interview turns, and reload reports. Supabase Postgres stores sessions and messages; Storage holds project PDFs.
- Edge Functions discover NVIDIA NIM chat models, check candidates, cache healthy models for ten minutes, and use model failover for questions and scoring.
- PDF text is extracted in the browser and limited to about 30,000 characters before it is sent for examination.

## Tech stack

Vite, React, TypeScript, Supabase (Auth, Postgres, Storage, Edge Functions), NVIDIA NIM OpenAI-compatible chat completions, PDF.js, and Lucide icons.

## Run locally

```sh
npm install
cp .env.example .env.local
npm run dev
```

Build the production app with `npm run build`.

## Environment variables

Browser-safe values belong in `.env.local`. NVIDIA credentials and model overrides belong only in Supabase Edge Function secrets.

| Variable | Location | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Vite | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Vite | Browser-safe Supabase publishable key |
| `VITE_ENABLE_GOOGLE` | Vite | Render Google sign-in only when `true` |
| `NVIDIA_API_KEY` | Edge Function secrets | Required NVIDIA API credential; without it, live examination returns a clear error |
| `NVIDIA_MODEL_QUESTION` | Edge Function secrets | Optional healthy-model override for questions |
| `NVIDIA_MODEL_SCORING` | Edge Function secrets | Optional healthy-model override for scoring |
| `NVIDIA_MODEL_BACKUP` | Edge Function secrets | Optional healthy-model override for failover |

Model overrides are checked against NVIDIA's model catalog and health-tested. Unavailable models are ignored. Never put NVIDIA keys or Supabase service-role keys in Vite variables or source control.

## Roadmap

- Project tutor
- Computer-based tests
- Voice practice
- Supervisor dashboard

## Team

Built for Campus Build 2026.
