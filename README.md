# Defence Room

## Problem

Final-year students often get limited practice explaining their research, defending their methods, and responding to questions before a real project defence.

## Solution

Defence Room lets a student practise with a three-examiner AI panel before the real defence. The student shares a project report, answers one question at a time, and receives a readiness scorecard with specific revision priorities.

## How it works

1. Enter a project title, department or course, institution, and a readable project PDF. Text is extracted in the browser and capped at 30,000 characters. PDFs must be no larger than 10 MB; scanned PDFs need OCR before they can be used.
2. Answer eight main questions from the Methodology, Evidence, and Impact examiners. A weak answer may receive one pushback follow-up before the panel moves on.
3. Review a score out of 100, four category scores, and topics to revisit. The report can be printed or used to retry the defence.

The Upload, Defence, and Report routes remain usable as a guest. The **Try with a sample project** button starts a scripted practice when local demo mode is enabled or when the NVIDIA API key is not configured on the Edge Functions.

## Architecture

- The Vite and React single-page app uses hash routes so it works on static hosting.
- PDF text extraction runs in the browser with PDF.js. The app sends extracted text and project metadata to Supabase Edge Functions.
- Supabase Edge Functions validate a session access token, call NVIDIA's OpenAI-compatible chat completions endpoint, validate the returned JSON, and store interview messages and the final scorecard in Postgres.
- Sessions use a nullable `user_id`. Guests keep working through session IDs and hashed access tokens; signed-in users' sessions can be associated with their Supabase Auth account.
- PDFs use the private `projects` Storage bucket and signed upload URLs. The examiner works from extracted report text.
- The browser uses only the Supabase URL and publishable key. Server keys and the NVIDIA key belong in Supabase Edge Function secrets.

## Tech stack

- Vite, React 19, TypeScript
- Supabase Auth, Postgres, Storage, and Edge Functions
- NVIDIA NIM OpenAI-compatible API
- `pdfjs-dist` for browser-side PDF text extraction
- Lucide React icons
- Hash-based navigation

## Run locally

1. Install a supported recent Node.js release and npm.
2. Copy `.env.example` to `.env.local`.
3. Run `npm install`.
4. Run `npm run dev` and open the local URL printed by Vite.
5. Run `npm run build` to create the production bundle in `dist/`.

Set `VITE_DEMO_MODE=true` to force the local scripted demo. Set it to `false` to use Supabase. Environment files are gitignored; commit only the safe template in `.env.example`.

## Environment variables

| Variable | Where it belongs | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Vite | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Vite | Browser-safe Supabase key |
| `VITE_DEMO_MODE` | Vite | Force the local scripted demo when `true` |
| `VITE_ENABLE_GOOGLE` | Vite | Show Google sign-in only when set to `true` |
| `NVIDIA_API_KEY` | Edge Function secrets | NVIDIA API credential; absence enables server demo responses |
| `NVIDIA_MODEL_QUESTION` | Edge Function secrets | Model used for interview questions |
| `NVIDIA_MODEL_SCORING` | Edge Function secrets | Model used for the final scorecard |
| `NVIDIA_MODEL_BACKUP` | Edge Function secrets | Fallback model after a primary request fails |

The current `meta/llama-4-maverick-17b-128e-instruct` fallback has been reported by NVIDIA as retired on 2026-07-27. Replace the value of `NVIDIA_MODEL_BACKUP` in Supabase with a currently supported NVIDIA NIM model before expecting live sessions to start when the primary model fails. No API secrets belong in the frontend or this repository.

## Supabase setup

Apply the migrations in `supabase/migrations/` in order. They extend the existing `sessions` and `messages` tables, enable row-level security, close direct browser-role table access, create the private 10 MB `projects` bucket, and add institution and nullable user ownership fields.

Deploy the Edge Functions under `supabase/functions/`:

- `start-session`
- `submit-answer`
- `get-session`
- `create-upload-url`

Set the Supabase project URL and server-side database key in the Edge Function environment. Set the NVIDIA secrets listed above in Supabase. The frontend should use only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Routes

- `#/` — Landing page and product overview
- `#/upload` — Project details, department search, institution, and PDF extraction
- `#/defence/:sessionId` — Examiner chat and eight-question progress
- `#/report/:sessionId` — Readiness scorecard and revision priorities
- `#/signin` — Optional email/password account access and guest entry

## Roadmap

- Tutor for targeted explanations of weak topics
- CBT-style practice questions
- Voice-based defence practice
- Supervisor dashboard for student progress

## Team

Defence Room was prepared for Campus Build 2026. Team member names were not included in the project brief and can be added here.

Built for Campus Build 2026.

