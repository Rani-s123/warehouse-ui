# Warehouse Management System

A small warehouse management application. The floor is a 5×5 grid (A1–E5): **A1** is the transfer point
and the other **24** locations hold one pallet each. Technicians load pallets (palletize at A1, then shuttle
to a free location) and unload them (back to A1, leaving stock). Auditors inspect occupancy and history,
and admins manage users. All roles see the live map, pallet details and shuttle status.

| | |
| --- | --- |
| UI repository (this repo) | `https://github.com/Rani-s123/warehouse-ui` |
| API repository | `https://github.com/Rani-s123/warehouse-api`, setup in its [README](https://github.com/Rani-s123/warehouse-api#readme) |
| Hosted UI / login | `https://warehouse-ui-one.vercel.app/login` |
| Hosted API | `https://warehouse-api-qa2x.onrender.com/health/` |
| Design | [DESIGN.md](DESIGN.md): interpretation, architecture, permissions, validation, history chart, trade-offs |
| AI usage | [AI_USAGE.md](AI_USAGE.md) |

**Demo usernames:** `demo_admin`, `demo_auditor`, `demo_technician`. Hosted passwords are supplied in
the submission form only.

## Stack

- **UI:** React 18 + TypeScript, Vite 6, MUI 6, Recharts, React Router. Tests: Playwright (Chromium).
- **API:** Django 5.2 + Django REST Framework, SQLite locally / Postgres hosted.
- **Supported runtimes:** Node.js **20 or newer** (developed on Node 25.8, npm 11), Python **3.12**.

## Running locally

### 1. API (see the [API README](https://github.com/Rani-s123/warehouse-api#readme) for details)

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
- Each demo role signs in to the API once per run, and that token is reused. Tests about the login
  form sign in through the UI.
- Tracing is off by default, because recording a trace for every test caused 30-second stalls on a
  slow disk. Use `PW_TRACE=1 npm test` to record traces for failures.

### Coverage

| Spec | What it proves |
| --- | --- |
| `auth-and-roles` | Wrong password is rejected; protected routes redirect to login and back; logout ends the session; each role sees only its navigation and controls; an auditor can inspect a pallet but has no load/unload controls; **the API itself** returns 401/403 for unauthenticated and wrong-role calls |
| `stock-operations` | Full load via dialog → map cell, details panel and server state change; unload → cell free and pallet in unloaded history; client validation blocks bad input; a duplicate pallet number is rejected by the server with a clear message and nothing changes; unloading a pallet that another session already replaced fails safely (409) and does not remove the new pallet |
| `map` | All 25 locations render; green for free and red for occupied (computed CSS), each with a "Free"/"Occupied" text label; A1 has a different colour and a transfer label; counts match the API; legend present; selecting A1 or an occupied cell shows the right panel |
| `concurrency` | Two simultaneous loads into the same location: exactly one 201 and one 409, and the stored pallet is the winner. A destination taken by another session while the dialog is open gives a clear error, the input is kept, and nothing is created |
| `live-updates` | A load and unload made by another session appear on an open map within **5 s** |
| `session` | Removing a user's access signs out their open browser session on the next poll, with an explanation; unloaded pallets stay visible as history on the Pallets page |
| `dashboard-and-shuttle` | Dashboard counts equal the live map; 7 history rows, each summing to 24, with the last one equal to "now"; every role sees shuttle values from the API |
| `user-admin` | Admin creates a technician (who can then log in), resets the password (old one fails, new one works), removes access (login refused); an admin cannot remove themself or create admins |
| `mobile` | Pixel 7: the grid fits, a load works, and navigation uses the drawer. 360 px: no page scrolls sideways and no cell label is clipped. This check was confirmed to fail on the earlier upper-case styling |

The API also has its own Django test suite (`python manage.py test warehouse`, 40 tests).

### Recorded results

Run on 2026-11-30 (UTC) on Windows 11 with Node 25.8.2, Python 3.12.10 and Playwright 1.65.1
(Chromium). The setup followed the evaluator's steps from a **fresh `git clone` of both repositories**:
new venv, `pip install -r requirements.txt`, `migrate`, `seed_demo` on a new SQLite file, `npm install`,
then `npm start` on non-default ports (UI 4399, API 8633) with `CORS_ALLOWED_ORIGINS` set explicitly.
The suite was run with `npm test`:

```
Running 22 tests using 1 worker
  ok  1 auth-and-roles › rejects a wrong password and keeps the user on the login page
  ok  2 auth-and-roles › protected pages redirect to login, and logout ends the session
  ok  3 auth-and-roles › admin sees every section including Users and Dashboard
  ok  4 auth-and-roles › technician can operate stock but has no Dashboard/Users access
  ok  5 auth-and-roles › auditor is read-only: can inspect a pallet but sees no Load/Unload controls
  ok  6 auth-and-roles › API rejects unauthenticated and wrong-role requests
  ok  7 concurrency › two simultaneous loads into the same location: exactly one wins
  ok  8 concurrency › destination taken by another session while the load dialog is open is rejected clearly
  ok  9 dashboard-and-shuttle › auditor dashboard matches live occupancy and shows a 7-day history
  ok 10 dashboard-and-shuttle › every role can view the shuttle status from the database
  ok 11 live-updates › map reflects another session's load and unload within five seconds
  ok 12 map › map shows all 25 locations with colour plus text, a distinct A1 and a legend
  ok 13 session › removing a user's access signs out their open session
  ok 14 session › unloaded pallets remain visible as history on the Pallets page
  ok 15 stock-operations › loads a pallet through the dialog and unloads it again
  ok 16 stock-operations › shows client-side validation errors and does not submit
  ok 17 stock-operations › server rejects a duplicate pallet number and the UI explains why
  ok 18 stock-operations › unloading a pallet that another session already removed fails safely
  ok 19 user-admin › admin creates a technician, resets the password and removes access
  ok 20 user-admin › admin cannot remove their own access or create an admin via the API
  ok 21 mobile › technician can navigate and load a pallet on a phone-sized screen
  ok 22 mobile › small phone (360px) › no page scrolls sideways on a phone and cell labels are not clipped
  22 passed (57.9s)
```

JSON reporter stats: `expected: 22, unexpected: 0, skipped: 0, flaky: 0`. No tests are skipped.

**Failures seen during development, all disclosed:**
- One test expected the map after a login redirect from `/dashboard`. The app correctly returns to
  `/dashboard`, so the test was fixed.
- In an earlier configuration the mobile test failed once and another test took 42 s. These were
  runner stalls caused by per-test trace recording, not app errors; the API answered in under a second.
  Tracing is now opt-in.
- The 360 px label test was deliberately run against the old styling first, and it failed as
  intended.

The suite has also passed several times in a row against the same, already-used database.

## Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `HOST`, `PORT` | `npm start` | Dev server bind address |
| `VITE_API_BASE_URL` / `REACT_APP_API_BASE_URL` / `API_BASE_URL` | UI build/dev | API base URL (first set wins) |
| `API_BASE_URL` | Playwright | API for test setup |
| `UI_BASE_URL` / `BASE_URL` | Playwright | UI under test |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | Playwright | JSON report path |
| `PW_TRACE` | Playwright | `1` records traces for failed tests (off by default; see below) |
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
- The production bundle is split into vendor chunks (react, MUI, charts; ~260 kB gzipped in total).
  Routes are not lazy-loaded.
- A shuttle status can only be changed in Django admin, so the shuttle-unavailable banner is covered
  by API tests and a manual check, not by Playwright.
- History days are UTC calendar days.

More detail is in [DESIGN.md](DESIGN.md#7-trade-offs-and-limitations).
