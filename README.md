# Trip Companion
A shared family trip planner for the phone's Home Screen. React, TypeScript, Vite, IndexedDB on each phone, Supabase in between.

- `npm install`, `npm run dev`, `npm test`
- `npm run build` makes `docs/`, the folder people open. GitHub Pages serves the root, and `index.html` there forwards to `docs/`. Do not change either: phones have saved that address
- `supabase/setup.sql` is run once in the family's Supabase project
- `scripts/check.mjs` drives two simulated phones against a real Postgres

Each phone saves first, then sends. Changes merge field by field. The project address, publishable key and family code live only in the invite link, never in this code.
Phone storage changes need a new step in `src/data/store.ts`; never edit an old one.
