# Tessora

A free, open-source, offline-first tracker for habits, money, to-dos and notes, with a Today screen and charts that show your trends. You enter everything by hand, and your data stays on your device.

Live at https://disa44ay.github.io/Tessora/. It is hosted on GitHub Pages, and every push to `main` that passes the checks is deployed there.

## Status
The five sections and the Today screen work. Task 10, the new look, is in progress: Welcome, Today and Habits are redone, and Money, To-dos, Notes and Settings still have the older look.

- [x] Idea, research, PRD, risk review
- [x] Installable offline app shell (Task 1)
- [x] Data tables and money helpers (Task 2)
- [x] Export, import, daily snapshots and backup folder (Task 3)
- [x] Habits and goals (Task 4)
- [x] Money and categories (Task 5)
- [x] To-dos (Task 6)
- [x] Notes with search (Task 7)
- [x] Dashboard with charts (Task 8)
- [x] Safety rails: backup and storage controls in Settings, usage stats (Task 9)
- [ ] Design (Task 10)
- [ ] 2-week daily-use gate

## What it does
- **Habits and goals:** a grid of habit rows by day for one month, with Previous and Next month. A tick is one tap. A habit has a start date and no end date, and a day before it, or a day that has not come yet, cannot be ticked. Two habits cannot share a name, ignoring capitals.
- **Money:** type an amount and a description, pick a category and a date, then tap Income or Expense. Built-in categories come with the app and you can add your own. The month list and totals are per currency, and different currencies are never added together.
- **To-dos:** text, date and time, all required. Pending to-dos come first by earliest due time, then "not done" ones, then done ones. A to-do that is still unticked 24 hours after its time shows "not done". When the app opens, it tells you how many pending to-dos are due.
- **Notes:** an optional title and a body. Search finds text in either, ignores capital letters, and matches part of a word.
- **Today:** four count cards, a Daily Habits card for ticking the last 7 days, a Money Snapshot, Today's Focus with three slots for to-dos due today, and a Quick Scratchpad that saves a note, plus a Quick Add button that opens the Habits, Money, To-dos or Notes screen. Below them, habit percentages per habit, overall and as a daily average, plus every past week, month and year. For money it shows one month: income and expense, weekly totals, days with entries and spending by category. Charts sit above the lists, with Daily, Weekly, Monthly and Yearly views. A tap on a bar or slice shows its numbers, and in the Daily view it lists that day's entries. Weeks run Monday to Sunday.
- **Country and currency:** the first run asks where you are from and sets your currency. Amounts show as the currency code, then the number, with digits grouped by currency: `USD 2,200`, `BDT 1,00,000`.
- **Backups:** export and import, a daily snapshot inside the app (the last 7 are kept), and a reminder when you have not exported for more than 7 days.
- **Settings:** holds the country, all the backup buttons (export, import, choose a backup folder, restore one of the last 7 in-app copies, and restore the readable entries of a damaged backup), a line saying whether the browser keeps your data, and a line counting the days you used the app out of the last 14.

Not planned for version 1: accounts, a server, automatic parsing or AI.

## How it works
Tessora is a Preact app built with Vite and plain JavaScript. It runs entirely in the browser and stores data in IndexedDB through Dexie.

### Architecture
![Architecture of Tessora: screens call controllers, controllers use pure rules and a data layer that writes to the browser database, which is copied to a backup folder and an export file.](docs/diagrams/architecture.svg)

In words: a screen sends what you did to a controller. The controller checks it with pure rules, which are plain functions that never touch the database, and reads or writes rows through the data layer. The data layer stores them in the browser database, which is the working copy. From there the data is copied to a backup folder where the browser allows it, and to an export file when you ask. A service worker caches the app so it opens offline.

The code follows the same split:

| Folder | What it holds |
|---|---|
| `src/pages` and `src/components` | Screens and the small parts they share |
| `src/controllers` | One module per feature: habits, money, tasks, notes, dashboard, settings, export, import, snapshots, backup folder |
| `src/lib` | Pure rules: money, dates, validation, statistics, chart data, user messages |
| `src/models` | Table definitions, the save, edit and soft-delete helpers, and export-file migrations |
| `tests` | Unit and integration tests mirroring `src`, and the offline end-to-end tests |

### Saving an entry
![Sequence of saving a money entry: the screen asks the controller, which checks the rules and either saves the row and shows Expense saved, or returns a reason that the screen turns into a message.](docs/diagrams/save-sequence.svg)

Every save follows this path. The controller checks the input first. A valid entry is written with its `updated_at` and a backup copy is scheduled soon after. An invalid one returns a reason, and the screen shows a message written for that exact case.

### Importing a backup
![Flowchart of importing a backup: a file is checked, then a snapshot is taken, rows are merged with the newest edit winning, the result is saved and written to the backup folder, and a message tells the user what happened.](docs/diagrams/import-flow.svg)

An import never changes anything until the file passes every check. After that, a snapshot is taken, the rows are merged in one transaction, and a message reports the result.

## Your data
- No account, no server and no network calls. Everything works offline.
- The app keeps your data in the browser. That is the working copy.
- On Chromium browsers (Chrome, Edge, Samsung on Android and desktop) the app also writes a backup copy to a folder you pick, shortly after your changes. The folder keeps the current file and one earlier file. A damaged file is kept aside with a list of its problems. On Android, Chrome asks for folder permission again after a reload or restart, and a Reconnect button handles that.
- On iPhone Safari and Firefox there is no folder access. You tap Export and save the file. On iPhone, add the app to the home screen before you enter data.
- Moving to another device means exporting on one and importing on the other. This is a copy, not a live sync.
- An import merges row by row. Entries are matched by their creation time, and the newest edit or delete wins. Deleted entries are hidden in the app and kept in the exported file.

## Run it yourself
```
npm install
npm run dev        # development server
npm test           # unit, integration and component tests (Vitest)
npm run test:e2e   # offline smoke and flow tests (Playwright)
npm run build      # production build
npm run size       # reports the bundle size
```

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
- The stack is Preact, Vite, plain JavaScript, Dexie, Chart.js, Vitest and Playwright.
- Checks run on pushes to `main` and `test`. Only `main` is deployed.

Rules every change must keep:
1. It works fully offline. No server, no analytics and no network calls by default.
2. It stays free and open source (MIT), with no paid dependency.
3. Data is always exportable in the documented format.
4. Every entry is editable, and deleting asks "Confirm delete?" first.
5. Money is stored as whole minor units with an ISO 4217 code on every row, never as floats.
6. Deletes are soft, and every write sets `updated_at`.
7. It stays light on CPU and RAM and installs on any device (D14).
