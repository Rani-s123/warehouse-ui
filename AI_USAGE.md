# AI usage

## Tools

- **Claude Code** (Anthropic), used in the Claude desktop app with Claude models, as a coding agent
  with file editing, terminal and an embedded browser.

## What it was used for

| Task | How AI was involved |
| --- | --- |
| Reading the brief and planning | Summarised the PDF brief into requirements, roles and execution conventions; proposed the stack (Vite + MUI, DRF, token auth, polling) |
| API | Generated models, migrations (including the grid data migration), service layer, serializers, views, the `seed_demo` command and Django tests |
| UI | Generated the React pages and components, API client, auth context and polling hook |
| Tests | Wrote the Playwright suite and helpers, plus the Django test suite |
| Docs | Drafted README, DESIGN, AI_USAGE and the API README |
| Environment | Installed Python 3.12 (winget), created the venv, installed npm packages and Playwright Chromium |

## How the output was checked

- **API unit tests**: `python manage.py test warehouse` passed (28 tests). They cover role
  permissions per endpoint, validation, occupied/duplicate/stale conflicts, shuttle-fault blocking,
  token expiry and per-session logout, end-of-day history arithmetic, and seed idempotency.
- **Manual API checks**: ran `migrate` and `seed_demo` twice on a fresh SQLite file and confirmed no
  duplicates ("Pallets already exist: stock and history left unchanged"). Then called `/health/`, login,
  map, dashboard, shuttle and an auditor load (→ 403) with real HTTP requests.
- **Visual checks in a browser**: opened the running UI, checked the map colours and labels, the A1
  styling, the details panel for an occupied cell and the dashboard chart.
- **Playwright**: the full suite runs against the real UI and API. 16/16 passed, and a second run on
  the same database also passed, which checks repeatability.
- **Type checks and build**: `tsc` for the app and for the tests, and `npm run build`.

## Concrete corrections made during the work

- **Authentication redesign.** The first draft used DRF's built-in `authtoken`, which has one shared
  token per user. Logging out in one browser would then sign the user out everywhere, which also breaks
  parallel test sessions. It was replaced by per-session, expiring, hashed tokens (`warehouse/auth.py`),
  and a test checks that logout only revokes the current session.
- **Unload safety.** The unload dialog first read the pallet from live polled data, so a background
  refresh could swap or close the dialog. It now snapshots the confirmed pallet and sends its
  `pallet_id`, and the API rejects the unload if a different pallet is now at that location. A
  Playwright test covers this race.
- **History design.** The first plan stored daily occupancy snapshots. It was changed to reconstruct
  each day from pallet load/unload timestamps, so history cannot drift from the current state. The seed
  now creates real backdated pallets and movements instead of synthetic numbers.
- **MUI version mismatch.** Grid code first used the MUI v7 `Grid` API with `size` props, but v6 was
  installed. It was switched to `Grid2`, and the typecheck confirmed the fix.
- **Wrong test expectation.** One Playwright test expected the map after a login redirect from
  `/dashboard`. The app correctly returns the user to `/dashboard`, so the test was corrected to assert
  that behaviour.
- **Pallet list ordering bug.** An early `order_by` expression mixed sort keys incorrectly. It was
  rewritten as an explicit mapping.

## Remaining uncertainty

- Hosting (Render + Neon + a static host) is configured but was **not deployed** from this session. The
  hosted URLs in the README are placeholders until deployment is done and checked by hand.
- Tested on Windows with Node 25 and Python 3.12 only. The evaluator's Node 20/22 and Linux environment
  have not been tried.
- The 5-second live-update check passes locally. It depends on network latency and polling, so it is
  less certain on slow hosted cold starts (not part of the local suite).
