# Design

## 1. Interpretation of the brief

A small, correct warehouse system rather than a broad one. The floor is a fixed 5×5 grid. **A1** is the
transfer point and never holds stock. The other **24** locations hold at most one pallet each. A shuttle
moves pallets between A1 and storage, and every operation completes instantly.

- **Load** = palletize at A1, then transfer to a chosen free storage location, as one atomic action.
  The pallet never "waits" at A1, because A1 is transient.
- **Unload** = transfer the pallet from its location back to A1, where it immediately **leaves stock**.
  There is no separate "clear tray" step. The pallet record is kept as history (it is not deleted).
- Three roles with the brief's responsibilities. Every rule is enforced in the API; the UI only hides
  controls a role cannot use.

## 2. Architecture

```
React + TS (Vite, MUI, Recharts)  ──HTTPS/JSON, Token header──▶  Django + DRF  ──▶  SQLite (local) / Postgres (hosted)
   polling every 3 s (map)                                        services.py = all stock rules
```

- **UI repo** (`warehouse-ui`): `src/api/client.ts` is the single fetch wrapper (base URL, token header,
  error normalisation, 401 → sign-out). `AuthContext` holds the user and role. Each page is a
  self-contained component, and `usePolling` drives live data.
- **API repo** (`warehouse-api`): one Django app, `warehouse`. Views are thin. `services.py` holds
  load, unload and history logic, `permissions.py` the role checks, `auth.py` session tokens.

### Data model

| Model | Key fields | Notes |
| --- | --- | --- |
| `Location` | `code` (A1…E5), `row`, `column`, `is_transfer` | 25 rows created by a **data migration**, so the grid exists after `migrate` |
| `Pallet` | `pallet_number`, `barcode`, `item_name`, `quantity`, `location` → Location, `loaded_at/by`, `unloaded_at/by` | **In stock ⇔ `unloaded_at IS NULL`** |
| `Movement` | `pallet`, `kind` (load/unload), `location_code`, `performed_by` (+ username snapshot), `created_at` | Append-only audit log |
| `Shuttle` | `identifier`, `status`, `battery_percent` | One row seeded; read-only in the app |
| `Profile` | `user` 1-1, `role` (admin/auditor/technician) | Django `User` handles passwords |
| `AuthToken` | `user`, `key_hash` (SHA-256), `expires_at` | One per login session |

Database-level guarantees (partial unique indexes, which work on both SQLite and Postgres):

- `one_active_pallet_per_location`: unique `location` where `unloaded_at IS NULL`
- `unique_active_pallet_number`, `unique_active_barcode`: unique among in-stock pallets
- `quantity > 0`, `battery_percent <= 100`

So even if two requests race past the application checks, the database rejects the second, and the
service turns that `IntegrityError` into the same 409 message. A Playwright test fires two loads into
the same location at once and asserts exactly one 201 and one 409.

On SQLite, transactions start with `BEGIN IMMEDIATE` (writers queue instead of hitting "database is
locked" on lock upgrade), and the database runs in WAL mode so the 3-second map polling never waits
behind a write.

## 3. Workflows and permissions

| Capability | Admin | Auditor | Technician |
| --- | :-: | :-: | :-: |
| Map, pallet details, pallet list, movements, shuttle | ✓ | ✓ | ✓ |
| Load / unload | ✓ | – | ✓ |
| Dashboard (stats + history) | ✓ | ✓ | – |
| User administration | ✓ | – | – |

**Shuttle availability**: if the stored shuttle status is `FAULT` or `MAINTENANCE`, the API refuses
loads and unloads (409 `shuttle_unavailable`). The map shows a warning banner and disables the
Load/Unload buttons, using the `shuttle` block included in every map poll.

**Load** (`POST /api/stock/load/`), inside one transaction:
1. Validate the input format (400).
2. Shuttle must not be `FAULT`/`MAINTENANCE` (409).
3. Destination must be an existing **storage** location (A1 → 400) and must be **free** (409).
4. Pallet number and barcode must not belong to a pallet currently in stock (409).
5. Create the pallet and a `load` movement.

**Unload** (`POST /api/stock/unload/ {location, pallet_id}`):
1. The location must hold a pallet (409 "already empty").
2. Optional `pallet_id` guard. The UI always sends the id of the pallet the user confirmed. If someone
   else has unloaded it and another pallet now sits there, the request is rejected (409 `stale_pallet`)
   rather than silently unloading the wrong pallet.
3. Set `unloaded_at/by` and write an `unload` movement.

**Users** (admin only): create auditor or technician accounts, change role, set a password,
remove/restore access.
- *Remove access* deactivates the account and deletes its session tokens immediately. It does not
  delete the user, because movements reference users and the audit trail should survive.
- Admins cannot change their own role or access, and cannot change other admins. This stops
  self-lockout and removal of the last admin. Admin accounts come only from `seed_demo` or
  `createsuperuser`, because the brief says admins assign "auditor or technician roles".
- New passwords go through Django's validators (min 8, not common, not all-numeric). Resetting a
  password signs that user out everywhere.

**Authentication**: `POST /api/auth/login/` returns a random token. Only its SHA-256 hash is stored,
and it expires after 12 h (configurable). Each login gets its own token, so logging out in one browser
does not end other sessions. After 10 failed sign-ins for the same username from the same IP, further
attempts get a 429 for 15 minutes, and a successful sign-in resets the counter. Tokens are sent in the
`Authorization` header rather than cookies, so CSRF does not apply. CORS is restricted to configured UI
origins. These are normalised (a trailing slash or path is stripped, because `django-cors-headers` refuses
to start otherwise), and local loopback origins on any port are accepted so `localhost` vs `127.0.0.1`
cannot break a local run. Loopback is disabled for hosted deployments. The UI keeps the token in `localStorage`, a known XSS trade-off accepted for this scope.
An expired or revoked token causes a 401, and the UI returns to the login page with a message.

## 4. Live updates

The map polls `GET /api/warehouse/map/` every **3 s**. Requests never overlap, and polling pauses while
the tab is hidden and refreshes immediately when it is visible again. Worst-case propagation is about
3 s plus one request, which fits the 5-second requirement. After the user's own operation the map
refreshes immediately. The dashboard and shuttle page poll every 5 s. Polling was chosen over
WebSockets because it needs no extra infrastructure and works on free hosting.

## 5. The historical occupancy chart

**Definition of a daily value**:
- For each of the 6 previous UTC days: the number of storage locations occupied at **the end of that
  day (23:59:59.999 UTC)**.
- For the 7th point, today: occupancy **now**.
- Free = 24 − occupied.

The values are **not stored**. They are reconstructed from the pallet lifecycle: a pallet counts on a
day if `loaded_at ≤ end_of_day` and it was not unloaded before then. Consequences:
- History always agrees with current state: the last point equals the live count on the map.
- No snapshot job is needed, and a day with no activity simply carries the previous level forward.
- Operations made through the app appear in history automatically.

**Sample history**: `seed_demo` (on an empty database) replays a fixed-seed simulation. It loads
8 opening pallets the day before the window, then performs 1–4 loads and 0–3 unloads on each of the
6 previous days. The resulting pallets and movements are backdated real records. The chart therefore
shows genuine history that leads to today's stock, and the same pallets are visible as unloaded
history in the Pallets page. Dates are relative to the seeding day, so the window is always populated.

## 6. Validation and failure handling

| Field | Rule |
| --- | --- |
| Pallet number | 1–32 chars `[A-Z0-9_-]`, stored upper-case, unique among in-stock pallets |
| Barcode | 4–64 chars `[A-Za-z0-9._-]`, case-sensitive, unique among in-stock pallets |
| Item name | 1–100 chars, trimmed |
| Quantity | integer 1–100 000 |
| Destination | existing location, not A1, free |

- A pallet number or barcode **may be reused after the pallet has left stock**. Real pallets are reused,
  and history stays unambiguous because each load is a new record.
- The UI validates the same rules first, so the user gets instant feedback. The server stays
  authoritative and returns field-level errors, which the dialog shows on the matching field.
- The load dialog stays open on failure and keeps the input. If the chosen destination is taken by
  another session while the dialog is open, it is flagged ("was just taken").
- Submit buttons are disabled while a request runs, so double clicks cannot double-submit. Even if
  they did, the second request would fail with a 409.
- Unload asks for confirmation because it cannot be undone.
- Network failure shows "Cannot reach the server", and the map keeps showing the last known state
  with an error banner.

## 7. Trade-offs and limitations

- **Polling instead of push**: simple and robust, at the cost of a constant small request load.
- **Token in localStorage**: simple for a SPA; an httpOnly cookie plus CSRF would be safer.
- **History in UTC days**: avoids per-user timezone ambiguity; the dashboard labels days as UTC.
- **History is computed on read** (7 count queries). This is fine for 24 locations; a large warehouse
  would need daily snapshots.
- **Shuttle is static data**: status gates operations (`FAULT`/`MAINTENANCE` block load and unload),
  but there is no UI to change it. Use Django admin at `/admin/` with the demo admin account.
- **No pallet editing or move-between-locations**: these are not in the brief, and every change of a
  physical location should go through A1.
- The login lockout counter lives in process memory: it resets on restart and is per worker. Behind
  a proxy that hides client IPs (e.g. Render), it is effectively per username, so someone could
  deliberately lock an account for 15 minutes. That is the usual trade-off between brute-force
  protection and lockout abuse.
- Removing a user's access takes effect on their next request: an open session sees a 401 on its
  next 3-second poll and returns to the login page with an explanation (covered by an e2e test).

## 8. Deferred work

- Server-sent events or WebSockets for instant updates.
- Daily occupancy snapshots and configurable timezone.
- Audit log page with filters, and CSV export for auditors.
- Password change by the user themselves; forced password change on first login.
- Shuttle status editing and battery telemetry.
