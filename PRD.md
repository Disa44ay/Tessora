# PRD

## 1. Problem
Tracking tasks, notes, spending, loans, habits and goals takes 4–5 separate apps. Each one needs forms and taps, so logging gets abandoned. The closest all-in-one option (Clatri) is paid and cloud/AI-dependent.

## 2. Goal
One capture box. Type naturally (English, Banglish, Bangla). The app files it into the right place, tracks progress against daily/monthly/yearly targets, and keeps all data on the device.

## 3. User
First user: the builder, in Bangladesh, typing mixed Bangla/English shorthand on a phone daily. The product is open source for people in any country: they pick their country on first run and see amounts in that country's currency code.

## 4. Requirements

### Must (MVP)
| ID | Feature | Requirement |
|---|---|---|
| F1 | Quick capture | Home screen = one text box. Capture → saved in ≤2 taps |
| F2 | Smart parser | Splits input into clauses, classifies each, extracts fields |
| F3 | Confirm card | Shows parsed result before save; one tap to save or edit |
| F4 | Learn from corrections | Edits save a word → type mapping; parser checks it first next time |
| F5 | Activity log | Things done: what, start, end, duration |
| F6 | Tasks | To-dos: title, due, done/undone |
| F7 | Notes | Free text, fallback for anything unmatched |
| F8 | Money | kind = expense / income / lent / borrowed; amount; currency; person; category; settled |
| F9 | Habits | Define habit, log daily, show streak |
| F10 | Export | One-tap JSON backup via share sheet / download |
| F11 | Import | Validate → snapshot → atomic merge → undo |
| F12 | Auto snapshots | Daily internal snapshot, keep last 7 |
| F13 | Backup reminder | Banner when last export > 7 days old |
| F14 | Undo | Undo any save/edit/delete |
| F21 | Country & currency | First run asks "Where are you from?" from a fixed list; amounts show as currency code + number (`USD 2200`, `BDT 100.50`), no symbol or full name; changeable in Settings (D13) |
| F23 | Storage folder | Where the browser supports it (checked at runtime), user picks a folder; the app writes there after every write: save, edit, delete, undo, import, and reads it at launch; "Reconnect folder" when permission lapses; not available on iPhone (D16) |
| F22 | Same data across devices | Devices share data by exporting JSON on one and importing on the other: records combine by id, the newer edit wins, and the result is written to the storage folder. Each import is one-way (D16) |

### Should (v1.1–v1.2)
| ID | Feature |
|---|---|
| F15 | Goals & targets: metric + period (day/month/year) + target, progress bar |
| F16 | Loan balances per person |
| F17 | Optional "smart mode": on-device tiny classifier model (~20–30 MB download) |
| F18 | PIN lock |
| F19 | CSV export |
| F20 | Android APK via Capacitor with auto-backup to a Syncthing folder |

### Won't (for now)
- Cloud server, accounts, multi-user, sharing
- Real-time (live, collaborative) sync
- Custom-trained large model
- Heavy charts beyond progress bars

## 5. Non-functional requirements
| Area | Target |
|---|---|
| Resources | Gentle on CPU and RAM, installs without hassle on any device, including with the optional AI model. |
| Optimization | No fixed limits; most optimized option, measured before implementing (D14) |
| Offline | 100% of features work without internet |
| Platforms | Android, iPhone, desktop — one PWA codebase |
| Cost | Zero: free hosting (GitHub Pages / Netlify), no paid APIs |
| License | MIT; open-source dependencies only |
| Privacy | No analytics, no network calls by default |
| Reliability | Atomic writes; money stored as integer minor units with a currency code; schema-versioned export |
| Usability | No forms required for logging; everything editable after |

## 6. Phases & gates
1. **MVP** (F1–F14, F21–F23), ~1–2 weekends.
   **Gate:** use it daily for 2 weeks. If not used → stop; idea failed cheaply.
2. **v1.1:** F15, F16.
3. **v1.2:** F17, F18, F19 (only if rules misfile too often / privacy needed).
4. **v1.3:** F20 (only if PWA backup friction hurts).

## 7. Success metrics
- Used on ≥12 of 14 days in the gate period
- ≥90% of entries saved without editing the confirm card
- Zero data loss events
- Export → import on a second device restores 100% of records
