# Production Roadmap

Step-by-step path from an empty folder to a shipped, installable app. It expands the build order in [FEATURE_ENGINEERING.md](FEATURE_ENGINEERING.md) into concrete tasks. Details live in the other docs; this file says what to do, in what order, and how to know each step is done.

Only the MVP gets task-level detail. Every later phase sits behind the 2-week usage gate (D11) and may never be built.

## Global constraints

Every task must respect these. Values are copied from [PRD.md](PRD.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

| Constraint | Value |
|---|---|
| Resources | Gentle on CPU and RAM, installs without hassle on any device, including with the optional AI model. |
| Optimization | No fixed limits; most optimized option, measured before implementing (D14) |
| Capture | Saved in ≤ 2 taps |
| Offline | 100% of features work without internet |
| Network | No analytics, no network calls by default (no CDN fonts or scripts) |
| Money | Integer minor units plus an ISO 4217 code per row; shown as `USD 2200`, never a symbol (D13) |
| Export | `app: "APP_ID"`, `schema_version`, documented format |
| Writes | Atomic; soft delete; undo or confirm on every data change |
| Cost and license | Zero cost, MIT, open-source dependencies only |

## Phase 0: Decisions and setup (half a day)

### 0.1 Pin the open choices

The docs leave these open. Recommended answers below; record the final ones in [DECISIONS.md](DECISIONS.md) as D17 onward (D13 to D16 are already settled).

| # | Question | Recommendation | Why |
|---|---|---|---|
| a | Preact or React | Preact + `@preact/preset-vite` | Smallest runtime |
| b | Language | TypeScript, strict mode | Parser and money logic need types |
| c | Test runner | Vitest (unit), Playwright (one offline smoke test) | Vitest shares Vite config; Playwright can force offline |
| d | IDs and dates | `crypto.randomUUID()`, native `Date` and `Intl` | No dependency needed |
| e | Time zone | Device local time for "today", "tomorrow", habit dates and the daily snapshot | Bangladesh is UTC+6; using UTC dates would shift entries made before 6 am to the previous day |
| f | Undo mechanism | In-memory stack of inverse operations, one per save/edit/delete, cleared on reload. Older recovery uses snapshots | The data model has soft delete and snapshots but no undo log |
| g | What "learn from corrections" stores | Clause skeleton: normalized clause with numbers replaced by `#` and the detected person removed (`lunch 120tk` → `lunch #tk`). Single-word mappings only when the user picks the word on the edit card | Mapping a common word like "from" would misfile everything after it |
| h | Repayment linking | Link to the person's oldest open loan. Loan is settled when linked repayments total ≥ its amount. Partial repayment leaves it open with the remainder shown. Overpayment shows a warning on the confirm card | Spec says "links open loan" but not which one |
| i | Money with no kind word | Currency amount and no other kind signal → expense (matches `lunch 120tk`). Bare number with a money verb → the user's currency (RISKS ambiguity rule) | Implied by the acceptance tests, never stated |
| j | Device-only settings | New `meta` key-value table (`last_export_at`, `persist_granted`, gate counters). Not exported, except `country` and `currency`, which export as `settings` | Backup banner (F13) needs a stored export date; no table holds it |
| k | Hosting | GitHub Pages, ASCII repo name `APP_ID`, Vite `base: '/APP_ID/'` | Free; GitHub drops `'` and `৳` from repo names, and the base path must match the repo |
| l | Merge clock (open) | Hybrid logical clock, to confirm | Plain `updated_at` can drop edits when clocks drift; changing base fields after v1 needs a migration (RISKS #18) |
| m | Cross-device data | Settled (D16): JSON export on one device, import on the other; no third-party provider | F22, D16 |
| n | App name (open) | Replaces every `APP_ID`. Set it before the first real export | The export key cannot change later without breaking import |

### 0.2 Project setup
- [ ] `git init`, add `LICENSE` (MIT) and `.gitignore`.
- [ ] Scaffold: `npm create vite@latest` with the Preact TS template. Add `dexie`, `vite-plugin-pwa`, `vitest`, `@playwright/test`.
- [ ] Scripts in `package.json`: `dev`, `build`, `test`, `test:e2e`, `size` (reports gzipped JS+CSS size; no limit).
- [ ] GitHub Actions workflow: typecheck, `test`, `build`, `size`, then deploy `dist/` to Pages on `main`.

**Done when:** CI is green on an empty app and the Pages URL loads.

### Folder layout
```
src/
  lib/       currencies.ts (country list), money.ts (toMinor, formatMoney), date.ts (localDate, addDays), digits.ts (Bangla → 0-9)
  db/        schema.ts (Dexie tables + versions), repo.ts (CRUD), undo.ts, meta.ts
  backup/    export.ts, import.ts, validate.ts, migrate.ts, snapshot.ts
  parser/    normalize.ts, split.ts, extract.ts, classify.ts, rules.ts, parse.ts
  ui/        Capture.tsx, ConfirmCard.tsx, Banner.tsx, lists/*.tsx
tests/       mirrors src/, plus parser.acceptance.test.ts and e2e/offline.spec.ts
```

## Phase 1: MVP (F1 to F14, F21 to F23)

Tasks 1 to 3 and task 4 are independent. The parser can be built in parallel with the storage work.

### Task 1: PWA shell
- `vite-plugin-pwa` with `registerType: 'prompt'`, manifest (name, icons, `display: standalone`), precache all assets.
- Request `navigator.storage.persist()` on every launch; store the result in `meta`; show a one-time warning if denied (RISKS #8).
- When opened in iPhone Safari (not from the icon), show an "Add to Home Screen" hint: the tab and the icon keep separate copies of the data (D15).
- Update flow: "New version available" banner; reload only when the capture box is empty, so an unsaved entry is never lost.
- Use system fonts only. Android and iOS both ship Bangla fonts.

**Done when:** installs to the home screen on your phone, opens in airplane mode, update banner appears after a redeploy.

### Task 2: Tables, CRUD and undo
- Dexie schema for every table in ARCHITECTURE.md plus `meta`. All rows carry the base fields (`id`, `created_at`, `updated_at`, `deleted_at`, `source_text`).
- `repo.ts`: `add(table, fields)`, `update(table, id, patch)`, `softDelete(table, id)`, `list(table, filter?)`. Every write sets `updated_at` and pushes an inverse operation to `undo.ts`.
- `undo.ts`: `undo(): Promise<boolean>` reverses the last operation.
- `lib/currencies.ts`: the country list from ARCHITECTURE.md (country, code, minor digits, input words). `currencyFor(country)` and `currenciesForWord(word)`.
- `lib/money.ts`: `toMinor("100.50", "BDT") === 10050`; `toMinor("1500", "JPY") === 1500`; rejects more decimals than the currency allows. `formatMoney(220000, "USD") === "USD 2200"`; `formatMoney(10050, "BDT") === "BDT 100.50"`. No symbols anywhere in output.
- `lib/date.ts`: `localDate(d)` returns `YYYY-MM-DD` in device time.
- `lib/digits.ts`: `toAsciiDigits("৫০০") === "500"`. Shared with the parser's normalize step, so Task 4 stays independent.

**Tests:** add/edit/soft-delete each table; undo each of the three; `toMinor` edge cases (`"0.1"`, `"1,000"`, `toAsciiDigits("৫০০")`, `"1.5"` for JPY rejected); `formatMoney` never outputs a symbol; a date at 01:00 local time maps to the local day, not the UTC day.

**Done when:** tests pass and records survive a reload.

### Task 3: Export, import, snapshots (before any capture UI)
- `exportAll(): ExportFile` in the exact format from ARCHITECTURE.md, soft-deleted rows included so deletions merge.
- Share via `navigator.share` with a file; fall back to a download. Set `meta.last_export_at`.
- `importFile(json)`: the 6-step merge rule from ARCHITECTURE.md (reject → migrate → validate → snapshot → one transaction, newer `updated_at` wins → undo).
- Storage folder (F23): if `showDirectoryPicker` exists, let the user pick a folder and store the handle. Write the export format there after every write (save, edit, delete, undo, import), keeping a few rotated older files. At launch read and merge it. Show "Reconnect folder" when permission has lapsed. Test on a real Android phone: normal folders can be picked and permission persists.
- `takeSnapshot()` on first open each local day; keep the last 7. `restoreSnapshot(id)`.
- `migrate.ts` starts with an empty v1 migration list so the mechanism exists before it is needed.

**Tests:** export → wipe → import restores every record; a file with `app: "other"` is rejected and nothing changes; a record with a float amount or an unknown currency code is rejected; `settings` export and are applied only on a device with none; same `id` with older `updated_at` does not overwrite; import then undo restores the pre-import state; an 8th snapshot drops the oldest. Storage folder, with a fake directory handle: every kind of write updates the folder file; launch merges the folder into an empty database; a corrupt newest file falls back to the previous rotated file; lapsed permission shows "Reconnect folder" and loses nothing. Two devices: A holds day-1 entries, B holds day-2 entries; import A into B, and B holds both and its folder file is updated; import B into A, and both hold identical record sets, including a soft-deleted row.

**Done when:** all pass, plus a manual export from the phone imports on a laptop with 100% of records, and on the daily Android phone a normal folder can be picked and permission persists.

### Task 4: Rules parser
- `parse(text, ctx): ParsedItem[]` where `ctx = { dictionary, habits, now, currency }` (`currency` is the user's default code) and `ParsedItem = { type, fields, source_text }`, type one of `activity | task | note | money | habit_log`.
- Pipeline as in ARCHITECTURE.md. Fix these spec problems first, each with a failing test:

| Problem in the current spec | Fix | Test input → expected |
|---|---|---|
| Splitting on `.` and `,` breaks numbers | Split only on `.` or `,` not between digits | `paid 100.50 tk` → expense 10050 BDT; `rent 1,000 taka` → expense 100000 BDT |
| Currency words hard-coded to taka | Read words from `currencies.ts`; accept them before or after the number; shared words resolve per D13 | `৫০০ টাকা রিকশা` → expense 50000 BDT; `tk 500 rickshaw` → 50000 BDT; `lunch $12` with default USD → 1200 USD; `book $12` with default BDT → 1200 USD |
| Durations and times read as amounts | Extract time ranges and durations first; amounts skip claimed numbers | `studied 2 hours and spent 50 on tea` → activity 120 min + expense 5000 in the default currency |
| `[-–to]+` is a character class, not "to" | Use `(?:-|–|to)` | `10 to 12 class` → activity 10:00–12:00 |
| Repayment needs DB state | Keep `parse` pure: output `money/lent` with `repayment: true` and the person. Linking happens at save time (Task 5) | `ankush returned 200` → money/lent, 20000 BDT, ankush, `repayment: true` |

- Every row of the acceptance table in ARCHITECTURE.md becomes a test in `tests/parser.acceptance.test.ts`.
- Benchmark test: record the average parse time of 100 typical sentences.

**Done when:** all acceptance and fix tests pass. No UI needed.

### Task 5: Capture box and confirm card
- First run (F21): "Where are you from?" picker from `currencies.ts`, saved to `meta.country` and `meta.currency`. Shown once, before the capture box.
- Home screen is the capture box (F1). Enter → `parse` → confirm card listing each item (F3). Money items show the code, e.g. `USD 2200`.
- One tap saves all items (tap 2). Tapping an item opens inline edit: type, amount, currency, times, person, due.
- Saving writes through `repo.ts`, so undo works. Keep `source_text` on every record.
- Repayments link to an open loan at save time using decision 0.1h. Test: `ankush returned 200` with two open loans links to the older one; a repayment equal to the remainder marks that loan settled.
- Increment `meta` counters: `saves_total`, `saves_edited` (for the gate metric).

**Done when:** typing the README example and tapping save produces one activity and one lent record in 2 taps.

### Task 6: Lists
- One screen per type: Activity, Task, Note, Money, Habit. Each supports view, edit, soft delete with undo.
- Money list shows totals by kind and by currency; spending totals use `expense` only (RISKS #2); different currencies are never summed (RISKS #16).
- Tasks: toggle done. Habits: define a habit, tap to log today, show the current streak.

**Done when:** every type can be created by capture and edited from its list.

### Task 7: Learn from corrections
- When a confirm-card edit changes an item's type, save the clause skeleton (decision 0.1g) to `dictionary`.
- Dictionary is checked before rules (step 1 of the pipeline).

**Tests:** correct `gym 1h` from activity to habit_log once → `gym 2h` files as habit_log; a correction never stores a bare stop word; dictionary entries export and import.

**Done when:** tests pass and the edit-once behaviour works on the phone.

### Task 8: Safety rails
- Backup banner (F13): red when `last_export_at` is missing or > 7 days old, one tap to export.
- Undo toast after every save, edit, delete and import (F14).
- Settings screen: country (changes the default currency for new entries only), export, import, restore snapshot, storage-persist status.
- Gate stats screen: days with at least one entry in the last 14 (from `created_at`), and `1 - saves_edited / saves_total`. All local, no analytics.

**Done when:** banner appears when the clock is moved forward 8 days; stats match a hand count.

### Task 9: Release hardening
- [ ] Playwright smoke test: load app, go offline, capture an entry, reload, entry still there.
- [ ] Installability check in DevTools > Application (manifest and service worker show no errors).
- [ ] iPhone: clear Safari history and website data, then confirm the home-screen app still has its entries.
- [ ] Android: clear Chrome site data, then record whether the installed app lost its entries.
- [ ] Lighthouse accessibility check: labels on inputs, 44 px tap targets, readable contrast.
- [ ] Record bundle size, load time, RAM and CPU use on your real phone over a throttled connection.
- [ ] Error handling: uncaught errors show a toast with copyable details instead of a blank screen.
- [ ] README: install steps for Android and iPhone, backup advice, privacy statement (no network calls).
- [ ] Tag `v1.0.0`, deploy, install on your phone from the Pages URL.

**Done when:** every item in the FEATURE_ENGINEERING definition of done holds for F1 to F14 and F21 to F23.

## Phase 2: Usage gate (2 weeks)

- Use the app daily. Change nothing except bug fixes.
- Each evening, glance at the gate stats screen. Note misfiled inputs; they become parser tests later.
- Export a backup at least weekly. At the end, test export → import on a second device.

**Pass:** used on ≥ 12 of 14 days, ≥ 90% saved without edits, zero data loss, second-device restore 100%.
**Fail:** stop. Write down why in DECISIONS.md. The idea failed cheaply, which is the point of the gate.

## Phase 3: v1.1 (only after the gate passes)

| Feature | Steps | Done when |
|---|---|---|
| F15 Goals | Add `goals` CRUD; compute progress by querying the source table for the period (never store progress); progress bar per goal | "Study 60 h this month" shows the correct sum from activities |
| F16 Loan balances | Per-person, per-currency view: lent minus repayments, borrowed minus repayments, using decision 0.1h | Balances match a hand count of 10 mixed loans |

Each follows the 12-step recipe in FEATURE_ENGINEERING.md, including export coverage and a schema bump if the shape changes.

## Phase 4: v1.2 (each item only if its trigger fires)

| Feature | Trigger | Key steps |
|---|---|---|
| F17 Smart mode | Rules misfile > 10% during real use | Follow the smart-mode section in FEATURE_ENGINEERING.md: 200+ labelled examples, 20% holdout, must beat rules, optional download, type only |
| F18 PIN lock | You want privacy on an unlocked phone | PIN screen on open; PIN hash in `meta`; no recovery other than a backup file |
| F19 CSV export | You need data in a spreadsheet | One CSV per table from the same export data; amount and currency code in separate columns |

## Phase 5: v1.3 (only if PWA backup friction hurts)

F20: wrap the same build with Capacitor for Android, write the daily export to a Syncthing folder. iPhone stays on the PWA (D1).

## Running order at a glance

| Order | Step | Can run in parallel with |
|---|---|---|
| 1 | Phase 0 decisions and setup | |
| 2 | Tasks 1, 2, 3 | Task 4 |
| 3 | Tasks 5, 6, 7, 8 | |
| 4 | Task 9, tag v1.0.0 | |
| 5 | 2-week gate | |
| 6 | v1.1, then v1.2 and v1.3 only on trigger | |
