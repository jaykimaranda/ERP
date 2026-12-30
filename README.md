# Track ERP

A small app for a business that buys and sells products.
The screens use Next.js, React, TypeScript and shadcn/ui. The backend uses FastAPI (Python) and Supabase.

## Open it

First time only (Windows):

1. Run `npm install`.
2. Run `py -m venv backend/.venv`, then `backend\.venv\Scripts\python -m pip install -r backend/requirements.txt`.
3. Copy `backend/.env.example` to `backend/.env` and fill it in. Git ignores that file. Never put its values anywhere else.

Every time:

1. Run `npm run backend` in one terminal and `npm run dev` in another.
2. Open http://localhost:3000 in your browser.

## Log in

The first time, the app asks you to set up the first admin. That only works on this computer, and only while there are no users.
Admins add everyone else on the Users page. Supabase keeps the passwords, and people are logged out after 60 minutes without use (`LOGOUT_AFTER_MINUTES`).

With `DEMO_LOGIN=true` in `backend/.env`, the login page offers "Try the demo": one shared staff account that can only look. Keep it off once real records are in the app.

Every page shows the records in Supabase. When something changes, also in Supabase's Table Editor, every open screen shows it within a few seconds.

The database starts with made-up records. Take them out with `supabase/sample-data/clear.sql` before real use. Set your own time zone in the `settings` table, so that "today" is your day.

## On Vercel

`vercel.json` runs the screens and the backend together in one Vercel project, in Tokyo next to the database. Every push to `main` goes live.
The settings from `backend/.env` go into the project's Environment Variables in Vercel, never into GitHub.
The first admin can only be made on your own computer.

## Where things are

- `src/components/views`: one file per page
- `src/lib/store.tsx`: holds the records for every page, and asks for them again after a live signal
- `src/lib/changes.ts`: every change a person can make
- `src/lib/erp.ts`: the numbers on the screens, worked out from the records
- `src/lib/accounts.ts`: who is logged in, as the screens see it
- `backend/app`: the backend. `dependencies.py` checks who is asking and what they may do, and `routers` has one file per part and holds the rules, such as "shipping takes stock out and creates the invoice". `live.py` sends the live signal.
- `backend/tests`: run on an empty Supabase on your computer (`supabase start`), never on the real one
- `supabase`: the database
- `src/app/globals.css`: colors

