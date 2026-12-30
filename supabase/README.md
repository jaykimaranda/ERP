# The ERP database

Notes for building the backend. This repository is public: no keys, passwords or connection strings in here.

The tables are in Supabase (Postgres 17). `migrations/` has the exact SQL that was run, in order. To change the database, add a new migration. Never edit an old one.

## Sample data

The database holds three sets of made-up rows. `sample-data/load.sql` added the first 112. `sample-data/load-more.sql` added 100 more records, plus 45 log entries that describe them, with no repeats. `sample-data/load-orders.sql` added more orders, invoices and payments, so that sales orders (30), purchase orders (20), invoices and bills (28) and payments (22) make 100. `sample-data/clear.sql` takes all of them out before real use. None of them is a migration, so they never run by themselves.

- Sample rows have an empty `created_by` (`user_id` in the log), because there were no users yet. Use a **left join** to get a person's name, and show "Sample data" when there is none.
- New rows still need a person. The `need_person` trigger checks that, and `clear.sql` swaps it back for the original `not null` rule.
- Each set continues the order numbers but starts again in October, so SO-0008 is older than SO-0007. Run the scripts in that order. Each stops if other orders or invoices were added in between.
- `clear.sql` removes only the sample rows, and stops without changing anything if someone has used them. Set `everything` to `true` in it to remove all ERP records for a fresh start. Users and settings stay either way.

## How it fits together

Screens (Next.js) → FastAPI → Supabase. Every read and write of ERP data goes through FastAPI.

Row security is on for every table, with no policies and no grants for `anon` and `authenticated`. That is on purpose: the public (publishable) key can't reach any table. Don't add policies to make a screen work. Supabase's "RLS enabled, no policy" notes are expected.

FastAPI connects straight to Postgres as `postgres`. On a network without IPv6, use the **Session pooler** string from Supabase's Connect button. Keep it, and the Supabase secret key, only in `backend/.env`.

## Tables

| Table | What it holds |
| --- | --- |
| `users` | `id` (same id as the Supabase login), `username`, `name`, `role`, `active` |
| `settings` | One row: `timezone` (UTC), `currency` (USD), `customer_terms_days` (14), `supplier_terms_days` (30) |
| `counters` | Last number used for orders, invoices, bills and exports |
| `products` | `sku` (unique, ignoring capitals), `name`, `category`, `unit`, `price`, `cost`, `reorder_at`, `archived` |
| `stock_movements` | `type` (Received, Sold, Adjusted), `change` (+ or -), the order or the `reason` |
| `stock_alerts` | One at most for each product: `level` (low, out), `read_by` (user ids) |
| `customers`, `suppliers` | `name` (unique, ignoring capitals), `phone`, `email` |
| `sales_orders`, `sales_order_items` | Status: New, Packing, Ready to ship, Shipped, Cancelled. Items keep the `price` at that time |
| `purchase_orders`, `purchase_order_items` | Status: Ordered, Received, Cancelled. Items keep the `cost` at that time |
| `invoices` | `kind` customer or supplier (a bill), its one order, `party_name`, `issued_on`, `due_on`, `total` |
| `payments` | `invoice_id`, `paid_on`, `amount`, `method` (Bank transfer, Cash, Card) |
| `activity_log` | `user_id`, `person`, `area`, `action`, `record`, `detail`, `products` (JSON, for the products download) |

Most tables need `created_by`, the id of the logged in user. `created_at` fills itself in. Order, invoice and payment dates have no default, so FastAPI must send them, using the business's own day and not UTC.

Stock is never stored: it is `sum(change)` of a product's movements. Paid, late and left to pay are also worked out, from `payments` and `due_on`.

## What the database checks

These are a safety net. FastAPI should check first, to give clear messages.

- Prices, costs, payments and totals are above 0. Use `Decimal`, never `float`.
- Stock can't go below 0, even when two people sell at once.
- Nobody can pay more than what is left on an invoice.
- A sale or delivery names its order, and a stock correction has a reason.
- `stock_movements`, `activity_log`, `invoices` and `payments` can only be added to.
- A product with history can't be deleted.

`select next_number('sales_order')` gives the next number, such as `SO-0001`. The others are `purchase_order`, `invoice`, `bill` and `export` (`ERP-001`). Call it in the same transaction as the insert.

## What FastAPI must do

- Save a change and its `activity_log` row in **one transaction**, so neither exists without the other.
- Ask for a reason when a price changes, and put it in the log.
- When an order ships or arrives: movements, status, invoice and log in one transaction. Lock the order row first, and add movements in `product_id` order, so that two people don't block each other.
- Update `stock_alerts` after a stock or reorder change, as `updateAlerts` in `src/lib/erp.ts` does.
- Check the role. **Admins only:** changing prices, archiving and deleting products, reading the log, and adding or changing users. Staff do the rest.

## Login

Passwords stay in Supabase Auth. Never save one in a table or the log.

Supabase Auth logs in with an email or phone, not a username. So FastAPI gives each user a hidden email made from the username, on a domain that nobody can own, such as `ana@erp.invalid`. This has **not been tested**: check that Supabase accepts the domain. Such an address gets no mail, so there is no "forgot password" email. An admin sets a new password instead.

`users.username` is 3 to 30 characters: small letters, numbers, dot, dash and underscore. Make it lowercase before saving and before logging in.

**Logging in**
1. The screen sends the username and password to FastAPI, which logs in to Supabase Auth with the hidden email.
2. Give the same message for a wrong username, a wrong password and an inactive user.
3. On every request, FastAPI verifies the token against the project's public keys (`/auth/v1/.well-known/jwks.json`, with the issuer and expiry), then reads `role` and `active` from `users`. Never take the role from the token or the screen.

A login with no row in `users`, or with `active = false`, has no access.

**Adding a user (admins only)**
1. Create the login with the Auth admin API (secret key, `email_confirm: true`).
2. Add the `users` row and the log entry. If that fails, delete the login again.

**The first admin**
The setup screen must work only while `users` is empty. Check that on the server, inside a transaction that runs `lock table public.users in exclusive mode` first, so two people can't both become the first admin.

**Later**
- People who leave are set to inactive, never deleted, because the history points to them.
- Don't let the last active admin be made inactive or changed to staff.
- Turn off "Allow new users to sign up" in Supabase. Admins can still add users.

## Live updates

After any change to a table, also in the Table Editor, a trigger sends an empty signal on the Postgres channel `erp_changes`. FastAPI listens to it (`backend/app/live.py`) and tells every open screen to ask for the records again, each with its own login. No record travels with the signal, so Supabase Realtime and the public key stay closed. A new table needs the same trigger, `tell_change()`.

`settings.timezone` decides which day is "today" and the times in the log. It starts as UTC.
