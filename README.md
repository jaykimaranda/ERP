# Small ERP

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

Only the login and users are real so far. Products, orders, invoices and the log on the screens are still samples.

## Where things are

- `src/components/views`: one file per page
- `src/lib/erp.ts`: the rules, such as "shipping takes stock out and creates the invoice"
- `src/lib/sample-data.ts` and `sample-log.ts`: the made-up numbers and log. These are not in the database yet.
- `src/lib/accounts.ts`: who is logged in, as the screens see it
- `backend/app`: the backend. `dependencies.py` checks who is asking and what they may do, and `routers` has one file per part.
- `backend/tests`: run on an empty Supabase on your computer (`supabase start`), never on the real one
- `supabase`: the database
- `src/app/globals.css`: colors

Changes to the samples are kept until you refresh the page. Users are saved.
