# Tessora

A free, open-source, offline-first tracker for habits, money, to-dos and notes, with a dashboard that shows your trends. You enter everything by hand, and your data stays on your device.

## Status
Early development. The offline app shell and the data layer (tables, money and date helpers) are built. The feature screens are not.

- [x] Idea, research, PRD, risk review
- [x] Installable offline app shell (Task 1)
- [x] Data tables and money helpers (Task 2)
- [ ] Export, import and backup folder (Task 3)
- [ ] Habits, money, to-dos, notes and dashboard screens
- [ ] 2-week daily-use gate

Live at https://disa44ay.github.io/Tessora/ (hosted on GitHub Pages). Every push to `main` that passes the checks is deployed there.

## Planned for version 1
- **Habits and goals:** a grid of habit rows by day, ticked by hand, with optional start and end dates.
- **Money:** type an amount and description, then tap Income or Expense. Categories, with custom ones allowed. Totals are per currency, and different currencies are never added together.
- **To-dos:** text, date and time. A to-do that is still unticked 24 hours after its time shows "not done".
- **Notes:** optional title and body, with search.
- **Dashboard:** habit percentages and money trends.
- **Country and currency:** the first run asks where you are from and sets your currency. Amounts show as the currency code, then the number, with digits grouped by currency: `USD 2,200`, `BDT 1,00,000`.
- **Backups:** export and import, a daily snapshot inside the app (the last 7 are kept), and a reminder when you have not exported for more than 7 days.

Not planned for version 1: accounts, a server, automatic parsing or AI.

## Your data
- No account, no server and no network calls. Everything works offline.
- The app keeps your data in the browser. That is the working copy.
- On Chromium browsers (Chrome, Edge, Samsung on Android and desktop) the app also writes a backup copy to a folder you pick, shortly after your changes. The folder keeps the current file and one earlier file. A damaged file is kept aside with a list of its problems.
- On iPhone Safari and Firefox there is no folder access. You tap Export and save the file. On iPhone, add the app to the home screen before you enter data.
- Moving to another device means exporting on one and importing on the other. This is a copy, not a live sync.
- An import merges row by row. Entries are matched by their creation time, and the newest edit or delete wins. Deleted entries are hidden in the app and kept in the exported file.

## Docs
| File | What's in it |
|---|---|
| [PRD.md](docs/PRD.md) | What we're building, requirements, scope, phases |
| [RESEARCH.md](docs/RESEARCH.md) | Competitors, PWA capabilities, on-device AI options, sources (dated record) |
| [RISKS.md](docs/RISKS.md) | Where this fails and the failsafe for each |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Stack, data model, export format, parser spec (maybe later) |
| [FEATURE_ENGINEERING.md](docs/FEATURE_ENGINEERING.md) | Step-by-step recipe for building every feature |
| [DECISIONS.md](docs/DECISIONS.md) | Key decisions and why, so nobody re-argues them |
| [ROADMAP.md](docs/ROADMAP.md) | Step-by-step production plan, from empty folder to release and later phases |

## Contributing
Issues and pull requests are welcome. The project is licensed under the MIT License (see [LICENSE](LICENSE)).

- Read [DECISIONS.md](docs/DECISIONS.md) before proposing a change. To change a settled choice, add a new entry instead of editing the old one.
- The stack is Preact, Vite, plain JavaScript, Dexie, Vitest and Playwright.
- Commands: `npm run dev`, `npm test`, `npm run test:e2e`, `npm run build` and `npm run size`.

Rules every change must keep:
1. It works fully offline. No server, no analytics and no network calls by default.
2. It stays free and open source (MIT), with no paid dependency.
3. Data is always exportable in the documented format.
4. Every entry is editable, and deleting asks "Confirm delete?" first.
5. Money is stored as whole minor units with an ISO 4217 code on every row, never as floats.
6. Deletes are soft, and every write sets `updated_at`.
7. It stays light on CPU and RAM and installs on any device (D14).
