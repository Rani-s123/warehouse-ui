# Warehouse Management System

A small warehouse management application. The floor is a 5×5 grid (A1–E5): **A1** is the transfer point
and the other **24** locations hold one pallet each. Technicians load pallets (palletize at A1, then shuttle
to a free location) and unload them (back to A1, leaving stock). Auditors inspect occupancy and history,
and admins manage users. All roles see the live map, pallet details and shuttle status.

| | |
| --- | --- |
| UI repository (this repo) | `https://github.com/<you>/warehouse-ui` |
| API repository | `https://github.com/<you>/warehouse-api`, setup in its [README](https://github.com/<you>/warehouse-api#readme) |
| Hosted UI / login | `https://<ui-host>/login` |
| Hosted API | `https://<api-host>/health/` |
| Design | [DESIGN.md](DESIGN.md): interpretation, architecture, permissions, validation, history chart, trade-offs |
| AI usage | [AI_USAGE.md](AI_USAGE.md) |

**Demo usernames:** `demo_admin`, `demo_auditor`, `demo_technician`. Hosted passwords are supplied in
the submission form only.

## Stack

- **UI:** React 18 + TypeScript, Vite 6, MUI 6, Recharts, React Router. Tests: Playwright (Chromium).
- **API:** Django 5.2 + Django REST Framework, SQLite locally / Postgres hosted.
- **Supported runtimes:** Node.js **20 or newer** (developed on Node 25.8, npm 11), Python **3.12**.

## Running locally

### 1. API (see the [API README](https://github.com/<you>/warehouse-api#readme) for details)

```bash
cd warehouse-api
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export EVAL_ADMIN_USERNAME=demo_admin       EVAL_ADMIN_PASSWORD=<choose>
export EVAL_AUDITOR_USERNAME=demo_auditor   EVAL_AUDITOR_PASSWORD=<choose>
export EVAL_TECHNICIAN_USERNAME=demo_technician EVAL_TECHNICIAN_PASSWORD=<choose>
export SQLITE_PATH=./db.sqlite3
python manage.py migrate --noinput
python manage.py seed_demo          # idempotent: demo users, shuttle, sample stock + 7-day history
python manage.py runserver 127.0.0.1:8000 --noreload
```

### 2. UI

```bash
cd warehouse-ui
npm install
export VITE_API_BASE_URL=http://127.0.0.1:8000   # or REACT_APP_API_BASE_URL / API_BASE_URL
export HOST=127.0.0.1 PORT=3000
npm start                                        # http://127.0.0.1:3000
```

The API base URL is read from `VITE_API_BASE_URL`, then `REACT_APP_API_BASE_URL`, then `API_BASE_URL`
(default `http://127.0.0.1:8000`). The dev server honours `HOST` and `PORT` (defaults `127.0.0.1:3000`).
The API must allow the UI origin in `CORS_ALLOWED_ORIGINS` (localhost:3000 is allowed by default).

## Tests

With the API and UI both running and the same `EVAL_*` variables exported:

```bash
npx playwright install chromium     # once
export API_BASE_URL=http://127.0.0.1:8000 UI_BASE_URL=http://127.0.0.1:3000
npm test                            # = playwright test (Chromium, list + JSON reporter)
```

- The JSON report goes to `$PLAYWRIGHT_JSON_OUTPUT_FILE` (default `test-results/results.json`).
- The config starts no servers (no `webServer`); the evaluator starts UI and API itself.
- Tests read credentials only from `EVAL_*` variables. They create their own uniquely numbered pallets
  and users, clean up the pallets they load, and pick free locations at runtime, so the suite can be
  re-run against the same database. If the warehouse is full, a helper unloads one pallet first.
- It runs serially (1 worker) because all tests share one live database.

### Coverage

| Spec | What it proves |
| --- | --- |
| `auth-and-roles` | Wrong password is rejected; protected routes redirect to login and back; logout ends the session; each role sees only its navigation and controls; an auditor can inspect a pallet but has no load/unload controls; **the API itself** returns 401/403 for unauthenticated and wrong-role calls |
| `stock-operations` | Full load via dialog → map cell, details panel and server state change; unload → cell free and pallet in unloaded history; client validation blocks bad input; a duplicate pallet number is rejected by the server with a clear message and nothing changes; unloading a pallet that another session already replaced fails safely (409) and does not remove the new pallet |
| `live-updates` | A load and unload made by another session appear on an open map within **5 s** |
| `dashboard-and-shuttle` | Dashboard counts equal the live map; 7 history rows, each summing to 24, with the last one equal to "now"; every role sees shuttle values from the API |
| `user-admin` | Admin creates a technician (who can then log in), resets the password (old one fails, new one works), removes access (login refused); an admin cannot remove themself or create admins |
| `mobile` | On a Pixel 7 viewport the grid fits without horizontal scroll, a load works and navigation uses the drawer |

The API also has its own Django test suite (`python manage.py test warehouse`, 28 tests).

### Recorded results

Run on 2026-11-28 (UTC), Windows 11, Node 25.8.2, Python 3.12.10, Playwright 1.65.1 (Chromium), against a
freshly migrated and seeded SQLite database (`migrate` → `seed_demo` → `runserver`), using `npm test`:

```
Running 16 tests using 1 worker
  ok  1 auth-and-roles › rejects a wrong password and keeps the user on the login page
  ok  2 auth-and-roles › protected pages redirect to login, and logout ends the session
  ok  3 auth-and-roles › admin sees every section including Users and Dashboard
  ok  4 auth-and-roles › technician can operate stock but has no Dashboard/Users access
  ok  5 auth-and-roles › auditor is read-only: can inspect a pallet but sees no Load/Unload controls
  ok  6 auth-and-roles › API rejects unauthenticated and wrong-role requests
  ok  7 dashboard-and-shuttle › auditor dashboard matches live occupancy and shows a 7-day history
  ok  8 dashboard-and-shuttle › every role can view the shuttle status from the database
  ok  9 live-updates › map reflects another session's load and unload within five seconds
  ok 10 stock-operations › loads a pallet through the dialog and unloads it again
  ok 11 stock-operations › shows client-side validation errors and does not submit
  ok 12 stock-operations › server rejects a duplicate pallet number and the UI explains why
  ok 13 stock-operations › unloading a pallet that another session already removed fails safely
  ok 14 user-admin › admin creates a technician, resets the password and removes access
  ok 15 user-admin › admin cannot remove their own access or create an admin via the API
  ok 16 mobile › technician can navigate and load a pallet on a phone-sized screen
  16 passed (1.6m)
```

No skipped tests. During development one test failed because its expectation was wrong: after a
redirect from `/dashboard` the app returns the user to `/dashboard`, not to the map. The test now
asserts that behaviour. The suite was then run twice in a row against the same database, and both runs
passed.

## Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `HOST`, `PORT` | `npm start` | Dev server bind address |
| `VITE_API_BASE_URL` / `REACT_APP_API_BASE_URL` / `API_BASE_URL` | UI build/dev | API base URL (first set wins) |
| `API_BASE_URL` | Playwright | API for test setup |
| `UI_BASE_URL` / `BASE_URL` | Playwright | UI under test |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | Playwright | JSON report path |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_{USERNAME,PASSWORD}` | Playwright + API seed | Demo accounts |

See `.env.example` (placeholders only).

## Hosting

- **API** on Render's free web service (`render.yaml` in the API repo), with a **Neon** free Postgres
  database via `DATABASE_URL`. Render's filesystem is ephemeral, so SQLite is not used there. The start
  command runs `migrate` and `seed_demo` (idempotent) on every boot.
- **UI** as a static build (`npm run build`, output `dist/`) on Netlify, Vercel or Cloudflare Pages, with
  `VITE_API_BASE_URL` set to the hosted API at build time. SPA fallbacks are included (`public/_redirects`,
  `vercel.json`).
- The hosted API's `CORS_ALLOWED_ORIGINS` must contain the hosted UI origin.
- **Cold starts:** the free Render instance sleeps after about 15 minutes idle, so the first request can
  take 30–60 s. The login page shows a network error if that request times out; retrying succeeds.

## Known limitations

- Live updates use 3-second polling, not push.
- The session token is kept in `localStorage`, which is exposed to XSS. It expires after 12 h.
- Shuttle status is read-only in the app; change it through Django admin (`/admin/`).
- The production bundle is a single ~900 kB chunk (~260 kB gzipped); route-level code splitting was
  not done.
- History days are UTC calendar days.

More detail is in [DESIGN.md](DESIGN.md#7-trade-offs-and-limitations).
