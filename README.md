# Defence Room

Defence Room is a mobile-friendly practice space for final-year project defences. Students can enter project details, prepare for an AI examiner panel, and review a readiness scorecard.

## Run locally

1. Install Node.js 20.19+ and npm.
2. Copy `.env.example` to `.env.local`.
3. Run `npm install` and `npm run dev`.

Vite will show the local address in the terminal. The app uses hash routes, so the landing, upload, practice, and report screens work on static hosts too.

## Supabase

The browser client is initialized in `src/supabaseClient.ts` from `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The example values point to the connected Supabase project. Only the connection is set up: no database tables, storage buckets, upload handling, AI questioning, or scoring are implemented yet. The publishable key is intended for browser use; never add a Supabase secret or service-role key to frontend environment variables.

## Current screens

- Overview: introduction and three-step product flow.
- Upload project: title, department, and a local-only PDF selection preview.
- Practice room: chat-style placeholder with `Question 0 of 8`.
- Readiness report: scorecard placeholder and retry navigation.

Built for Campus Build 2026.
