# Decisions Log

Settled. Change only with a new entry explaining why.

| # | Decision | Why | Rejected |
|---|---|---|---|
| D1 | PWA, not native app | Free on iPhone too, one codebase, ~1–2 MB | Expo/React Native (iOS needs $99/yr), Flutter |
| D2 | Local-first, no server | Privacy, offline, zero cost, no paywall pressure | Neon Postgres backend (kept as possible future sync only) |
| D3 | Device independence = export/import file | Zero infra; merge-safe via uuid + updated_at | Real-time sync (too much engineering for v1) |
| D4 | Rules + learned dictionary first, AI optional | Deterministic, free, instant; AI never required | AI-only parsing |
| D5 | AI classifies type only; regex extracts values | AI must never invent money amounts | LLM extracting everything |
| D6 | Tiny classifier (~20–30 MB), not LLM | Lightweight, runs on weak phones | 0.5B+ LLM (~1 GB RAM) |
| D7 | Activity separate from Task | Done work ≠ to-do; keeps stats honest | Single task list |
| D8 | Money has 4 kinds | Loans must not pollute spending totals | Expense-only model |
| D9 | Amounts in integer minor units (poisha, cents). Generalized from "integer poisha" by D13 | No float rounding errors | Decimal floats |
| D10 | Soft delete + snapshots | Undo and recovery always possible | Hard delete |
| D11 | 2-week usage gate after MVP | Avoid building features for an app not used | Build everything upfront |
| D12 | MIT license | Max freedom, simple | GPL |
| D13 | Currency comes from the user's country. First run asks "Where are you from?" from a fixed list; each country maps to one ISO 4217 code. Amounts show as the short code then the number (`USD 2200`, `BDT 100.50`), never a symbol and never the full name. Every money row stores its own `currency` | Open-source product for any country, not only Bangladesh; per-row currency keeps old entries correct if the user changes country | Taka-only app; symbols such as ৳ or $ (ambiguous, font-dependent); one global currency setting with no per-row code |
| D14 | No fixed size, speed or RAM limits. Gentle on CPU and RAM, installs without hassle on any device, including with the optional AI model. Use the most optimized option and test it before implementing | The goal is any device; arbitrary numbers do not prove it | 300 KB bundle, 2 s load and 100 ms parse limits |
| D15 | One installed web app (home screen icon on Android and iPhone, browser or installed window on PC), same UI everywhere. A native build (Capacitor or Tauri) only later if needed. Cross-device sync not chosen yet; export/import moves data meanwhile | One codebase and one thing to focus on | Separate Android app plus web app now; native apps on every platform |
| D16 | Where the browser has a folder picker, data lives in a folder the user picks: written after every write (save, edit, delete, undo, import), read at launch; Dexie is the working copy. No third-party cloud provider. Without a picker (iPhone), data stays in app storage plus manual export. Devices share data by exporting JSON on one and importing on the other: records combine by id, the newer edit wins, and the result is written to the storage folder | Clearing the browser must not destroy data | Dropbox or Drive sync; browser storage only; a server of our own |
| D17 | Version 1 is fully manual: no parser, no classifier, no AI. Replaces D4, D5 and D6 for v1. They apply again only if a parser is ever built, which is not planned | The user wants direct, predictable entry first | Rules parser in the MVP |
| D18 | No activity log in v1. D7 no longer applies | Dropped from the v1 scope | Daily sheet with start and end times |
| D19 | Money is income or expense only. The loan kinds in D8 are "maybe later" | Matches a simple amount, description, Income/Expense screen | Four money kinds in v1 |
| D20 | Built-in categories. Expense: bill, rent, meds, grocery, tuition fee, transport, food, others. Income: salary, business, gift, others. Default is others. The user can add custom categories of either kind | Category totals on the dashboard without typing a category each time | Description only; fixed lists with no custom entries |
| D21 | A goal is a habit row with optional start and end dates, ticked by hand. No separate goals table | One concept to learn and store | Computed goals with metric and target |
| D22 | A to-do requires a date and time. It shows "not done" 24 hours after that time if unticked; this is computed, never stored, and it can still be ticked. A reminder shows when the app opens; how it works is open | Missed to-dos stay visible | Optional dates; a stored "missed" state |
| D23 | Habit percentages (daily average, weekly, monthly, yearly) and money trends live on the dashboard. The habit page is only the rows × days grid. The app has its own look, not that of the reference screenshot, with a bottom bar on phones | Keeps the habit page for ticking | Averages and weekly cards under the grid |
| D24 | Plain JavaScript, no TypeScript | User's choice | TypeScript strict |
| D25 | Preact for the UI | User's choice | React |
| D26 | Vitest for unit tests, Playwright for one offline browser test | User's choice | Not compared |
| D27 | Browser built-ins for IDs and dates (`crypto.randomUUID()`, `Date`, `Intl`); no library | User's choice | ID and date libraries |
| D28 | Device-only settings live in a `meta` key-value table (`last_export_at`, `persist_granted`, `persist_warning_shown`, `country`, `currency`). It is not exported, except `country` and `currency`, which export as `settings` | User's choice | Not compared |
| D29 | The UI stays a plain skeleton (plain HTML structure, no colours or styling) until every feature task works. Visual design is its own later task (ROADMAP Task 10) | User's choice | Design suggestions at the first screen |
| D30 | Amounts are typed with English (ASCII) digits only. No Bangla-digit conversion in v1; a Bangla-digit amount is rejected | User's choice | Converting Bangla digits to ASCII |
