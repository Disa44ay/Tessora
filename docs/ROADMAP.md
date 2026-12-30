# Production Roadmap

Step-by-step path from an empty folder to a shipped, installable app. It expands the build order in [FEATURE_ENGINEERING.md](FEATURE_ENGINEERING.md) into concrete tasks. Details live in the other docs; this file says what to do, in what order, and how to know each step is done.

Only the MVP gets task-level detail. Every later phase sits behind the 2-week usage gate (D11) and may never be built.

## Global constraints

Every task must respect these. Values are copied from [PRD.md](PRD.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

| Constraint | Value |
|---|---|
| Resources | Gentle on CPU and RAM, installs without hassle on any device. |
| Optimization | No fixed limits; most optimized option, measured before implementing (D14) |
| Logging | A habit tick is one tap; money saves on the Income/Expense tap |
| Offline | 100% of features work without internet |
| Network | No analytics, no network calls by default (no CDN fonts or scripts) |
| Money | Integer minor units plus an ISO 4217 code per row; shown as `USD 2,200`, never a symbol (D13, D32) |
| Export | `app: "tessora"`, `schema_version`, documented format |
| Writes | Atomic; soft delete; "Confirm delete?" before every delete; every entry editable (D31) |
| Cost and license | Zero cost, MIT, open-source dependencies only |

## Phase 0: Decisions and setup (half a day)

### 0.1 Pin the open choices

Status of each choice. Decided items point to their D number. Record each new decision in [DECISIONS.md](DECISIONS.md) as D51 onward (D13 to D50 are already settled). Rows marked "Open" are not decided; the text in them is only a suggestion.

| # | Question | Status | Why |
|---|---|---|---|
| a | Preact or React | Decided: Preact (D25) | Smallest runtime |
| b | Language | Decided: plain JavaScript (D24) | User's choice |
| c | Test runner | Decided: Vitest for unit tests, Playwright for one offline smoke test (D26) | Vitest shares Vite config; Playwright can force offline |
| d | IDs and dates | Decided: `crypto.randomUUID()`, native `Date` and `Intl` (D27) | No dependency needed |
| e | Time zone | Open, suggestion: Device local time for "today", "tomorrow", habit dates and the daily snapshot | Bangladesh is UTC+6; using UTC dates would shift entries made before 6 am to the previous day |
| f | Undo mechanism | Decided: no undo. Every entry is editable and deletes ask "Confirm delete?" (D31) | User's choice, 2026-12-07 |
| g | (Maybe later, parser) What "learn from corrections" stores | Maybe later, not decided: Clause skeleton: normalized clause with numbers replaced by `#` and the detected person removed (`lunch 120tk` → `lunch #tk`). Single-word mappings only when the user picks the word on the edit card | Mapping a common word like "from" would misfile everything after it |
| h | (Maybe later, loans) Repayment linking | Maybe later, not decided: Link to the person's oldest open loan. Loan is settled when linked repayments total ≥ its amount. Partial repayment leaves it open with the remainder shown. Overpayment shows a warning on the confirm card | Spec says "links open loan" but not which one |
| i | (Maybe later, parser) Money with no kind word | Maybe later, not decided: Currency amount and no other kind signal → expense (matches `lunch 120tk`). Bare number with a money verb → the user's currency (RISKS ambiguity rule) | Implied by the acceptance tests, never stated |
| j | Device-only settings | Decided: a `meta` key-value table (`last_export_at`, `persist_granted`, `persist_warning_shown`, `storage_folder`, `backup_pending`, `backup_written_at`, `backup_day`). Not exported, except `country` and `currency`, which export as `settings` (D28) | Backup banner (F13) needs a stored export date; no table holds it |
| k | Hosting | Decided: GitHub Pages, public repo, deployed from GitHub Actions on `main`, served at `/Tessora/` (D33) | Phone install and offline checks need an HTTPS address; they can run once the first deploy is live |
| l | Merge clock | Decided: plain `updated_at`, UTC to the millisecond; the newest wins; one row per entry, the older copy is dropped (D39) | User's choice, 2026-12-07; clock drift is covered in RISKS #18 |
| m | Cross-device data | Settled (D16, D34): files only. JSON export on one device, import on the other; no third-party provider; Google routes rejected | F22, D16, D34 |
| n | App name | Decided: Tessora. IndexedDB name and export `app` id `tessora`, manifest id `/Tessora/` (D37) | The export key cannot change later without breaking import |

### 0.2 Project setup
- [x] `git init`, `.gitignore` and `LICENSE` (MIT, Sayeed) are in the repo.
- [ ] Scaffold Vite with Preact and plain JavaScript (`npm create vite` prompts in a non-empty folder, so write the config by hand or scaffold in an empty folder and copy it in). Add `preact`, `@preact/preset-vite`, `dexie`, `vite-plugin-pwa`, `vitest`, `@playwright/test`.
- [ ] Scripts in `package.json`: `dev`, `build`, `test`, `test:e2e`, `size` (reports gzipped JS+CSS size; no limit).
- [ ] GitHub Actions workflow: `test`, `build`, `size`, then a deploy job to GitHub Pages that runs only on `main` (D33), then a step that requests the live page and fails the run unless it returns 200 (D41).

**Done when:** CI is green on an empty app. The hosted URL loads once hosting is chosen.

### Folder layout
```
src/
  components/   reusable pieces: Banner, dialogs, form fields
  layouts/      app frame: header, bottom bar
  pages/        Habits, Money, Todos, Notes, Dashboard, Settings
  models/       schema.js (Dexie tables and versions), meta.js, repo.js, migrate.js
  controllers/  export.js, import.js, snapshot.js, folder.js
  lib/          currencies.js, money.js, date.js, validate.js
scripts/        size.js
tests/          mirrors src/ and scripts/, plus e2e/offline.spec.js
```

## Phase 1: MVP (F6 to F14, F21 to F24)

Do tasks 1 to 3 first.

### Task 1: PWA shell
- `vite-plugin-pwa` with `registerType: 'prompt'`, manifest (name, icons, `display: standalone`), precache all assets.
- Create the Dexie database (`models/schema.js`) with only the `meta` table; Task 2 adds the other tables before the first release.
- Request `navigator.storage.persist()` on every launch; store the result in `meta`; show a one-time warning if denied (RISKS #8). The warning is tracked by the `meta` key `persist_warning_shown`.
- When opened in iPhone or iPad Safari (not from the icon), show an "Add to Home Screen" hint: the tab and the icon keep separate copies of the data (D15). An iPad in desktop mode counts as an iPad. Other iOS browsers do not get the hint.
- Update flow: "New version available" banner; reload only when no form has unsaved input, so an unsaved entry is never lost. If the user taps Update with unsaved input, show "Save first, then update."
- The app name is Tessora (0.1 n, D37). The placeholder `App` in the code is replaced in the rename step. It is used for the manifest, the page title and the page heading.
- Use system fonts only. Android and iOS both ship Bangla fonts.

**Done when:** unit tests pass. The phone checks (installs to the home screen, opens in airplane mode, update banner appears after a redeploy) are done once hosting is chosen, because they need an HTTPS address.

### Task 2: Tables and CRUD
- Add every table in ARCHITECTURE.md to the schema Task 1 started. All rows carry the base fields (`id`, `created_at`, `updated_at`, `deleted_at`).
- `repo.js`: `add(table, fields)`, `update(table, id, patch)`, `softDelete(table, id)`, `list(table, filter?)`. Every write sets `updated_at`. `add` and `update` refuse an incomplete or wrong row and name the field (D48).
- `lib/currencies.js`: the country list from ARCHITECTURE.md (country, code, minor digits). `currencyFor(country)`.
- `lib/money.js`: `toMinor("100.50", "BDT") === 10050`; `toMinor("1500", "JPY") === 1500`; rejects more decimals than the currency allows. `formatMoney(220000, "USD") === "USD 2,200"`; `formatMoney(10050, "BDT") === "BDT 100.50"`; `formatMoney(10000000, "BDT") === "BDT 1,00,000"` (lakh grouping for BDT, INR and PKR, Western grouping for every other code and as the fallback, D32). `toMinor` rejects any typed comma and any amount that is not more than zero. No symbols anywhere in output.
- `lib/date.js`: `localDate(d)` returns `YYYY-MM-DD` in device time.

**Tests:** add/edit/soft-delete each table; `toMinor` edge cases (`"0.1"`, `"1,000"` rejected as a typed comma, `"1.5"` for JPY rejected, zero rejected, Bangla digits such as `"৫০০"` rejected); `formatMoney` never outputs a symbol; a date at 01:00 local time maps to the local day, not the UTC day.

**Done when:** tests pass and records survive a reload.

### Task 3: Export, import, snapshots (before any entry screen)
- `exportAll(): ExportFile` in the exact format from ARCHITECTURE.md, soft-deleted rows included, with `created_at` and `updated_at`, so deletions merge (D39).
- Share via `navigator.share` with a file; fall back to a download. Set `meta.last_export_at`. An iPhone export is a new file each time, named `tessora-export-YYYY-MM-DD-HHMMSS.json` in device local time (D36, D44).
- `importFile(json)`: the merge rule from ARCHITECTURE.md (reject → migrate → validate → snapshot → one transaction). Rows match by `created_at` (UTC to the millisecond). The newest `updated_at` wins, whether the change is an edit or a delete, and the older copy is dropped; a winning delete stays as one soft-deleted row (D39). Equal `updated_at` keeps the row as it is and counts it unchanged (D45). Import means choosing a file; on Chromium the user can also choose or create the storage folder. An empty app takes the file as it is; otherwise it merges row by row.
- No new column for the merge (D39): `deleted_at` is the status, empty for active and set for deleted, and `updated_at` stays the edit time. Deleted rows are hidden in the app and appear in the exported file with `created_at` and `updated_at`. Use the schema-change skill if this task changes the shape of the export.
- Storage folder (F23): if `showDirectoryPicker` exists, let the user pick a folder and store the handle under the `meta` key `storage_folder` (D47). Keep one current file `tessora-backup.json`. Every write (save, edit, delete, import) marks the backup pending; the file is written 2 seconds after the last change and when the app is left, by one tab at a time, after merging it first if it changed outside the app, and a failed write stays pending (D50). Also keep `tessora-backup-previous.json`, the file as it stood before the first write of each day (D51). A current file that cannot be used is kept as `tessora-backup-damaged.json` and described in `tessora-backup-problems.json` (D52). The app checks its own file before writing, and a failed check is described in `tessora-backup-app-problems.json` (D55). "Existing user" opens the folder picker and reads the newest file there; that folder is both the restore source and the save target. At launch read and merge it. Show "Reconnect folder" when permission has lapsed. Test on a real Android phone: normal folders can be picked and permission persists. On Android, Chrome asks again after every reload or restart (confirmed 2026-12-10, D57).
- First run (D36): two buttons, "New user" and "Existing user". iPhone users are asked to add the app to the home screen before entering data. No name is asked (D40).
- `takeSnapshot()` on first open each local day: at most one in-app snapshot per local day, and a later one the same day, including the copy before an import, replaces it; keep the last 7 days (D46). `restoreSnapshot(id)`.
- `migrate.js` starts with an empty v1 migration list so the mechanism exists before it is needed.

**Tests:** export → wipe → import restores every record; a file with `app: "other"` is rejected and nothing changes; a record with a float amount or an unknown currency code is rejected; `settings` export and are applied only on a device with none; same `created_at` with older `updated_at` does not overwrite; a newer delete beats an older edit and a newer edit beats an older delete, and the losing copy is dropped; after a merge there is one row per `created_at`; a deleted row is hidden from `list()` and present in the export; an 8th day's snapshot drops the oldest; a second snapshot on the same day replaces the first. Storage folder, with a fake directory handle: every kind of write updates the current file; the previous file is written once a day; launch merges the folder into an empty database; a damaged current file is kept aside with a report and the earlier copy is used; a newer-version file is never overwritten; invalid own data writes nothing; lapsed permission shows "Reconnect folder" and loses nothing. Two devices: A holds day-1 entries, B holds day-2 entries; import A into B, and B holds both and its folder file is updated; import B into A, and both hold identical record sets, including a soft-deleted row.

**Done when:** all pass, plus a manual export from the phone imports on a laptop with 100% of records, and, once hosting gives an HTTPS address, on the daily Android phone a normal folder can be picked (done 2026-12-10; permission does not persist across restarts, D57).

### Task 4: Habit grid (F9)
- First run (F21): "Where are you from?" picker from `currencies.js`, saved to `meta.country` and `meta.currency`. Shown once.
- App frame with a bottom bar on phones. Plain skeleton, no styling (D29).
- Add, edit, delete a habit with a start date and no end date (D75). Grid of habit rows × day columns, with month navigation.

**Tests:** today and past days can be ticked, future days cannot; days outside the dates are greyed and not counted; a tick survives reload.

**Done when:** tests pass and ticking works on the phone.

### Task 5: Money and categories (F8)
- Amount and description fields, category picker (default others), date (default today), Income and Expense buttons that save.
- Add custom categories. List with edit and delete. Amount field takes English digits and an optional decimal point only; no typed commas (D30, D32).
- The balance is computed and can go negative. Open, for the planning of this task: a monthly budget is not in the v1 docs. The user said that if a budget is set, the app shows what is left, and if not, it shows separate income and expense totals with no net figure.

**Tests:** each button saves the right kind; an empty or invalid amount is rejected; a custom category exports and imports; amounts show as `BDT 120`.

**Done when:** tests pass and a wrong entry can be fixed from the list.

### Task 6: To-dos (F6)
- Text, date and time, all required. Done, edit, delete.
- "Not done" computed from due + 24 h (D22). Show pending to-dos when the app opens; the final reminder mechanism is open.

**Tests:** a missing date or time is rejected; 23 h 59 min after due is not "not done", 24 h after is; it can still be ticked.

**Done when:** tests pass.

### Task 7: Notes (F7)
Optional title and body; add, search, edit, delete.

**Done when:** search finds text in title or body, and deleting a note asks "Confirm delete?" first.

### Task 8: Dashboard (F24)
- Habit %: ticked days ÷ days in range, overall, per habit, daily average, weekly, monthly, yearly.
- Money: income vs expense by day, week, month; spending by category; tap a day for its entries. Currencies are never summed together.
- Decide what a "week" is first (PRD, Open).

**Tests:** percentages ignore out-of-range and future days; totals match a hand count; two currencies stay separate.

**Done when:** tests pass.

### Task 9: Safety rails
- Backup banner (F13): red when `last_export_at` is missing or > 7 days old, one tap to export. An always-visible "Last exported" date (D36).
- "Confirm delete?" before every delete (D31).
- Settings screen: country (changes the default currency for new entries only), export, import, restore snapshot, storage-persist status.
- Gate stats screen: days with at least one entry in the last 14 (from `created_at`). All local, no analytics.

**Done when:** banner appears when the clock is moved forward 8 days; stats match a hand count.

### Task 10: Design (skin)
Give the plain screens from Tasks 4 to 9 their visual design: colours, spacing and type, with the app's own look and the bottom bar on phones (D23). Until this task, every screen is a plain skeleton (D29).

Built: the Porcelain & Sapphire look from `docs/design-reference` (D76), with the floating edit box, the habit grid from the start day (D75) and the rebuilt Today screen.

Redo to match the mockups (D77), one screen at a time in this order, each with its own approved wording and a commit approved by the user:
- [x] Welcome: two-column layout, tagline, illustration, Start Fresh and Restore Data cards, offline pill.
- [x] Today: page title with date line, Quick Add, cards with bars, Daily Habits card, Today's Focus, Quick Scratchpad.
- [x] Habits: status line, title row with month arrows and New Habit button, three stat cards, grid card with starter chips and illustration.
- [x] Money: Quick Entry card, income and expense cards, category bars, ledger with empty state.
- [x] To-dos: New To-do card, Pending, Not Done and Done cards with counts.
- [x] Notes: count pill, full-width search, New Note, Saved Notes, starter templates.
- [x] Settings: Region, Backup, Snapshots and Diagnostics cards.
- [x] Fixes from the 2026-12-26 hands-on pass: "Delete cancelled.", messages clear on tab or gear tap, edit box focus (done) and Save reachable above the phone keyboard (checked on the phone, 2026-12-27), Today strip inside its card at 320 to 412 px.

**Done when:** you approve the look on your phone, light and dark.

### Task 11: Release hardening
- [ ] Playwright smoke test: load app, go offline, add an entry, reload, entry still there.
- [ ] Installability check in DevTools > Application (manifest and service worker show no errors).
- [ ] iPhone: clear Safari history and website data, then confirm the home-screen app still has its entries.
- [ ] Android: clear Chrome site data, then record whether the installed app lost its entries.
- [ ] Lighthouse accessibility check: labels on inputs, 44 px tap targets, readable contrast.
- [ ] Record bundle size, load time, RAM and CPU use on your real phone over a throttled connection.
- [ ] Error handling: uncaught errors show a toast with copyable details instead of a blank screen.
- [ ] README: install steps for Android and iPhone, backup advice, privacy statement (no network calls).
- [ ] Tag `v1.0.0`, deploy, install on your phone from the hosting URL.

**Done when:** every item in the FEATURE_ENGINEERING definition of done holds for F6 to F14 and F21 to F24.

## Phase 2: Usage gate (2 weeks)

- Use the app daily. Change nothing except bug fixes.
- Each evening, glance at the gate stats screen. Note anything slow or annoying to enter.
- Export a backup at least weekly. At the end, test export → import on a second device.

**Pass:** used on ≥ 12 of 14 days, zero data loss, second-device restore 100%.
**Fail:** stop. Write down why in DECISIONS.md. The idea failed cheaply, which is the point of the gate.

## Phase 3: Later (only after the gate passes, each only if needed)

| Feature | Trigger | Key steps |
|---|---|---|
| F18 PIN lock | You want privacy on an unlocked phone | PIN screen on open; PIN hash in `meta`; no recovery other than a backup file |
| F19 CSV export | You need data in a spreadsheet | One CSV per table from the same export data; amount and currency code in separate columns |
| F20 Android APK | PWA backup friction hurts | Wrap the same build with Capacitor, write the daily export to a Syncthing folder. iPhone stays on the PWA (D1) |

Each follows the 12-step recipe in FEATURE_ENGINEERING.md, including export coverage and a schema bump if the shape changes.

Maybe later, not planned: parser and smart mode (D17), loans (D19).

## Running order at a glance

| Order | Step | Can run in parallel with |
|---|---|---|
| 1 | Phase 0 decisions and setup | |
| 2 | Tasks 1, 2, 3 | |
| 3 | Task 4 (first run and app frame) | |
| 4 | Tasks 5, 6, 7 | each other |
| 5 | Tasks 8, 9 | |
| 6 | Task 10 (design) | |
| 7 | Task 11, tag v1.0.0 | |
| 8 | 2-week gate | |
| 9 | Later phase, only on trigger | |
