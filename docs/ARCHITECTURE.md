# Architecture

## Stack
| Layer | Choice | Why |
|---|---|---|
| App | PWA: Preact + Vite, plain JavaScript | Tiny, free, any device |
| Storage | IndexedDB via Dexie.js | Reliable, transactional, offline |
| Offline | Service worker (vite-plugin-pwa) | Installable, works without network |
| Hosting | GitHub Pages, served at `/Tessora/` (D33) | Free for public repos, HTTPS |
| Native later | Capacitor (Android APK) | Same code, real file access |

**Where data lives (D16, D34):** Dexie is the working copy. Where the browser has a folder picker (Chromium), the app writes a copy to the user's chosen folder shortly after changes (D50). Without a picker (iPhone, Firefox), Dexie is the only copy besides exports.

## Data model
Every table has these base fields:
```
id          uuid
created_at  ISO datetime
updated_at  ISO datetime   // merge key; always later than the version it changed (D103)
deleted_at  ISO datetime | null   // soft delete
```

| Table | Fields |
|---|---|
| tasks | title, due (date and time, required), done |
| notes | title (optional), body, history (optional: the earlier `updated_at` times this copy grew from, added by each edit, delete and restore, D100) |
| money | kind (expense/income), amount_minor (int), currency (ISO 4217 code, e.g. "BDT"), description, category (name), occurred_at |
| categories | name, kind (expense/income); custom entries only |
| habits | name, start_date (required; an old `end_date` may be stored but is ignored, D75) |
| habit_logs | habit_id, date, done |
| snapshots | taken_at, data (full export blob). `id` is the local day; the copy a restore takes has the day and the time, so it is never replaced (D97). Days after today do not count towards the 7 kept (D99) |
| meta | key, value. Device-only settings (`last_export_at`, `persist_granted`, `persist_warning_shown`, `storage_folder`, `backup_pending`, `backup_written_at`, `backup_day`, `country`, `currency`). Not exported, except `country` and `currency`, which export as `settings` (D28) |

Percentages, trends and a to-do's "not done" state are computed, never stored (D22). Built-in categories (D20) are constants in code, so two devices cannot create duplicate copies of them.

## Currency (D13)
- First run asks "Where are you from?" from a fixed list in `src/lib/currencies.js`. The choice sets the default currency; it can be changed in Settings and only affects new entries.
- Each list entry: country, ISO 4217 code and minor-unit digits. The input words in the table below are for the parser, which is maybe later.

"Input words" are used only by the parser (maybe later).

| Country | Code | Minor digits | Input words (any case) |
|---|---|---|---|
| Bangladesh | BDT | 2 | taka, tk, bdt, ৳, টাকা |
| India | INR | 2 | rupee, rupees, rs, inr, ₹ |
| Pakistan | PKR | 2 | rupee, rupees, rs, pkr |
| United States | USD | 2 | dollar, dollars, buck, bucks, usd, $ |
| Canada | CAD | 2 | dollar, dollars, cad, $ |
| Australia | AUD | 2 | dollar, dollars, aud, $ |
| United Kingdom | GBP | 2 | pound, pounds, gbp, £ |
| Euro area | EUR | 2 | euro, euros, eur, € |
| United Arab Emirates | AED | 2 | dirham, dirhams, aed |
| Saudi Arabia | SAR | 2 | riyal, riyals, sar |
| Malaysia | MYR | 2 | ringgit, rm, myr |
| Japan | JPY | 0 | yen, jpy, ¥ |

Starter list; more countries are added by editing this one file.

- **Storage:** `amount_minor` is an integer in the currency's minor unit (poisha, cents). JPY has 0 minor digits, so `amount_minor` is whole yen.
- **Display:** short code, space, number, with digits grouped by currency (D32): lakh grouping for BDT, INR and PKR, Western grouping for every other code and as the fallback. No symbol, no full name. Decimals only when non-zero: `USD 2,200`, `BDT 1,00,000`, `BDT 100.50`, `JPY 500`. A negative amount shows the minus after the code: `BDT -500` (D43, built at Task 5).
- **Typing:** amounts are typed as plain digits with an optional decimal point. A typed comma is rejected (D32).
- **New entries** use the current default currency. There is no per-entry currency picker.
- **Totals:** sums are per currency. Different currencies are never added together; there is no exchange-rate conversion (it would need the network).

## Export format
```json
{
  "app": "tessora",
  "schema_version": 2,
  "exported_at": "2026-11-26T10:00:00Z",
  "settings": { "country": "Bangladesh", "currency": "BDT" },
  "data": { "tasks": [], "notes": [], "money": [], "categories": [],
            "habits": [], "habit_logs": [] }
}
```

## Import / merge rule
1. Parse JSON; reject if `app` ≠ "tessora" or `schema_version` unknown.
2. Run migrations up to current version.
3. Validate every record with the same rules as saving (required fields, types, text that may not be blank, integer amounts, currency code in the list). Refuse the file when one table has two entries with the same `id` or `created_at`. Refuse a habit log whose habit is in neither the file nor this device (deleted habits count as present); the folder paths leave such logs out instead. List every problem (D53). Apply `settings` only when the device has none yet; otherwise keep the device's settings (rows carry their own currency).
4. Take a snapshot. It replaces today's in-app snapshot if there is one (D46).
5. In one transaction, match rows by `created_at` (UTC to the millisecond; an exported copy keeps it along with its `id`). The newest `updated_at` wins, whether the change is an edit or a delete. The older copy is dropped, and a winning delete stays as one soft-deleted row (D39). Equal `updated_at` keeps the row as it is and counts it unchanged (D45). A `created_at` with no match is inserted. When both copies of a note are live, differ in text and neither has the other's `updated_at` in its `history`, the older one is kept too, as a note of its own (D100). Its `id` and `created_at` come from the note and that version, so every device makes the same one. When the app is empty, the file is copied in as it is.
6. Join live habits and custom categories that share a name ignoring capitals and end spaces (D67), then widen each habit's dates to the earliest start and the latest end (D70).
7. Write the result to the storage folder (F23) where available. The folder file counts as changed by its content, not its modified time (D73), and is read again just before the write.

Opt-in recovery (D72): when step 3 refuses a file that reads but has bad rows, the user may restore the rows that pass. The same merge runs on the cleaned file after a snapshot (steps 4 to 7); an `id` clash with a different local entry skips that row.

## Maybe later: parser (not in v1, D17)
Everything below applies only if a parser is built. It would need an `activities` type, loan kinds, a `dictionary` table (word, type, field) and a `source_text` field, none of which v1 has.

- **Smart mode (optional):** Transformers.js + tiny classifier, on-device.
- **Code:** plain JavaScript, no dependencies.
- **Parsing:** a currency word in the clause sets that row's currency. No currency word → the user's default currency. A word shared by several currencies (`$`, `rs`, `dollar`) resolves to the user's currency when it is one of them, otherwise to the first in the list.

### Parser pipeline
```
text
 → normalize (lowercase, Bangla digits → 0-9, trim)
 → split clauses on: " and ", ",", ".", " ar ", newline
 → per clause:
     1. dictionary lookup (learned words)        → type
     2. smart mode classifier (if enabled)       → type
     3. built-in rules                           → type
     4. fallback                                 → note
 → extract fields with regex (amount, time range, date, person)
 → confirm card
```

#### Rule hints
| Signal | Pattern / words | Type |
|---|---|---|
| Time range | `\d{1,2}(:\d{2})?\s*(am|pm)?\s*[-–to]+\s*\d{1,2}(:\d{2})?\s*(am|pm)?` | activity |
| Duration | `\d+(\.\d+)?\s*(h|hr|hour|ghonta)` | activity |
| Amount | number with a currency word from `currencies.js` before or after it (`500 taka`, `$12`, `12 usd`) | money |
| Lent | took loan from me, nilo, dhar dilam, borrowed from me | money/lent |
| Borrowed | i borrowed, dhar nilam, loan nilam | money/borrowed |
| Repayment | returned, ferot dilo, paid back | money/lent + link |
| Income | salary, pelam, got, received, income | money/income |
| Expense | spent, paid, khoroch, kinlam, bought + amount | money/expense |
| Future | tomorrow, kal, next, need to, have to, korte hobe | task |
| Habit | clause contains a defined habit name + done/korlam | habit_log |

### Parser acceptance tests
User's country is Bangladesh (default BDT) unless the row says otherwise. Amounts are `amount_minor` with the row's currency.

| Input | Expected |
|---|---|
| i prepared for exam from 10-2 pm | activity, 10:00–14:00, 240 min |
| ankush took loan from me 500 taka | money/lent, 50000 BDT, ankush, unsettled |
| lunch 120tk | money/expense, 12000 BDT |
| ankush returned 200 | money/lent repayment → links open loan |
| salary pelam 25000 | money/income, 2500000 BDT |
| ৫০০ টাকা রিকশা | money/expense, 50000 BDT |
| spent 20 usd on book | money/expense, 2000 USD |
| lunch $12 (country United States) | money/expense, 1200 USD |
| paid 2200 for rent (country United States) | money/expense, 220000 USD |
| sushi 1500 yen | money/expense, 1500 JPY |
| gym done | habit_log if habit "gym" exists, else note |
| studied 2 hours and spent 50 on tea | activity 120 min + money/expense 5000 |
| submit report tomorrow | task, due tomorrow |
| feeling tired today | note |
| 11-1 meeting | activity, 11:00–13:00 |
| paid 100.50 tk | money/expense, 10050 BDT |
