# Defence Room

Defence Room helps final-year students practise talking about their project before the real defence. A student brings a project PDF, answers questions from a three-person examiner panel, then gets a readiness report with clear revision priorities.

## How it works

1. Add a project title, department and readable PDF. PDF text is extracted in the browser, limited to 30,000 characters and checked for readable text before a session starts. Files are limited to PDF and 10 MB.
2. Work through eight questions from the Methodology, Evidence and Impact examiners. The panel asks one question at a time and may ask one pushback follow-up when an answer needs more detail.
3. Review a score out of 100, four area scores and topics to revisit. You can retry or print the report.

The Upload, Defence and Report screens include sample/demo states. In local DEMO_MODE, the scripted eight-question flow and example report run in this browser without Supabase or model keys. The connected Supabase Edge Functions also default to scripted demo responses until a model provider is configured.

## Tech stack

- React 19, TypeScript and Vite
- Supabase Database, private Storage and Edge Functions
- `pdfjs-dist` for browser-side PDF text extraction
- Lucide React icons
- Hash navigation for static-host compatibility

## Run locally

1. Install Node.js 22.22+ (or 24.15+) and npm.
2. Copy `.env.example` to `.env.local`.
3. Run `npm install` and `npm run dev`.

Set `VITE_DEMO_MODE=true` to run a fully local scripted demo. Leave it `false` to call the connected Supabase Edge Functions. The example Supabase URL and publishable key are browser-safe; replace them if you use a different project.

## Supabase setup

The migration at `supabase/migrations/20261128000000_defence_room_sessions.sql` extends the existing `sessions` and `messages` tables, enables RLS, removes direct browser-role table permissions, and creates the private 10 MB PDF bucket named `projects`. It intentionally adds to the existing tables instead of dropping them.

The app uses `start-session`, `submit-answer`, `get-session` and `create-upload-url` Edge Functions. All database reads and writes run through the functions with Supabase's server-side secret key; the browser only uses the public Supabase URL and publishable key. Session access tokens are generated in the browser and stored hashed in the database. The private PDF upload uses a signed upload token.

Deploy the function folders under `supabase/functions/` to the project. Supabase injects its project URL and service-role key into Edge Function environments. Set `DEMO_MODE=true` while model keys are unavailable. To enable live examiner responses, set `DEMO_MODE=false` and add provider secrets from `.env.example` through Supabase Edge Function secrets. Never add model secrets or a service-role key to a `VITE_` variable or commit a `.env` file.

The supported provider order is Adaption/Gemma 4, Google Gemini, then NVIDIA. Adaption requires `ADAPTION_BASE_URL`, `ADAPTION_API_KEY` and `ADAPTION_MODEL`. Gemini uses `GEMINI_API_KEY` and an optional `GEMINI_MODEL`. NVIDIA uses `NVIDIA_API_KEY` and `NVIDIA_MODEL`. The app retries invalid or failed model responses once before moving to the next configured provider. When all providers fail, the answer stays in the session and the student can retry.

## Routes

- `#/` — Landing page and product overview
- `#/upload` — Project details, PDF extraction and sample project
- `#/defence/:sessionId` — Examiner chat and eight-round progress
- `#/report/:sessionId` — Readiness scorecard and revision links

## Roadmap

- Add student sign-in and account-based session history.
- Add OCR guidance for scanned PDFs.
- Tune examiner prompts with student and supervisor feedback.
- Add accessible keyboard and screen-reader review for the full defence flow.
- Add deployment monitoring and usage limits for model calls.

Built for Campus Build 2026.

