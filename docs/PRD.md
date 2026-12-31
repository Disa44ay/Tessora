# PRD

## 1. Problem
Tracking habits, spending, to-dos and notes takes several separate apps. The closest all-in-one option (Clatri) is paid and cloud/AI-dependent.

## 2. Goal
One app for habits, money, to-dos and notes, entered by hand, with a dashboard that shows trends. All data stays on the device.

## 3. User
First user: the builder, in Bangladesh, on a phone daily. The product is open source for people in any country: they pick their country on first run and see amounts in that country's currency code.

## 4. Requirements

### Must (MVP)
| ID | Feature | Requirement |
|---|---|---|
| F6 | To-dos | Text, date and time, all required. Mark done, edit, delete. Unticked 24 h after its time, it shows "not done", stays listed and can still be ticked. Reminder when the app opens |
| F7 | Notes | Optional title and body. Search, edit, delete |
| F8 | Money | Amount and description, then tap Income or Expense to save. Category defaults to others; custom categories allowed (D20). Date defaults to today and is editable. List with edit and delete |
| F9 | Habits & goals | A row is a name with a start date and no end date (D75). Grid of habit rows × day columns, ticked by hand. Today and past days only. Days before a row's start date are greyed and not counted |
| F24 | Dashboard | Habit %: overall, per habit, daily average, weekly, monthly and yearly trend. Money: income vs expense by day, week and month, spending by category, tap a day to see its entries |
| F10 | Export | One-tap JSON backup via share sheet / download |
| F11 | Import | Choose a file, or on Chromium a folder. Validate → snapshot → atomic merge: the newest `updated_at` wins and the older copy is dropped (D39), except that a note edited on two devices keeps both versions (D100) |
| F12 | Auto snapshots | Daily internal snapshot, keep last 7 |
| F13 | Backup reminder | An always-visible "Last exported" date, and a banner on open when there has been no export or the last one is more than 7 days old (D36) |
| F21 | Country & currency | First run asks "Where are you from?" from a fixed list; amounts show as currency code + number (`USD 2,200`, `BDT 100.50`; digits grouped by currency, D32), no symbol or full name; changeable in Settings (D13) |
| F23 | Storage folder | Where the browser supports it (checked at runtime), user picks a folder; the app writes there shortly after any save, edit, delete or import (D50), and reads it at launch; "Reconnect folder" when permission lapses; works only on Chromium browsers, not on iPhone Safari or Firefox (D16, D34, D36) |
| F22 | Same data across devices | Devices share data by exporting JSON on one and importing on the other: records match by creation date and time, the newest `updated_at` wins, the older copy is dropped, and the result is written to the storage folder where the browser allows it (D39). Each import is one-way (D16) |

### Later (only on need)
| ID | Feature |
|---|---|
| F18 | PIN lock |
| F19 | CSV export |
| F20 | Android APK via Capacitor with auto-backup to a Syncthing folder |

### Maybe later (not planned)
| ID | Feature |
|---|---|
| F1–F4 | One-box capture, parser, confirm card, learning from corrections (D17) |
| F16 | Loans and balances per person (D19) |
| F17 | "Smart mode": on-device tiny classifier model (~20–30 MB download) |

Dropped: F5 activity log (D18). F14 undo (D31). F15 goals is part of F9 (D21).

### Won't (for now)
- Cloud server, accounts, multi-user, sharing
- Real-time (live, collaborative) sync
- Custom-trained large model

### Open
- How the to-do reminder works.
- What a "week" is on the dashboard: days 1–7, 8–14 and so on, or calendar weeks.
- How to stop the same habit and day, ticked on two devices, from becoming two records after import.
- What renaming or deleting a custom category does to entries that use it.

## 5. Non-functional requirements
| Area | Target |
|---|---|
| Resources | Gentle on CPU and RAM, installs without hassle on any device. |
| Optimization | No fixed limits; most optimized option, measured before implementing (D14) |
| Offline | 100% of features work without internet |
| Platforms | Android, iPhone, desktop — one PWA codebase |
| Cost | Zero: free hosting (GitHub Pages, D33), no paid APIs |
| License | MIT; open-source dependencies only |
| Privacy | No analytics, no network calls by default |
| Reliability | Atomic writes; money stored as integer minor units with a currency code; schema-versioned export |
| Usability | A habit tick is one tap; money saves on the Income/Expense tap; everything editable after |
| Layout | Own visual design; bottom bar on phones (D23) |

## 6. Phases & gates
1. **MVP** (F6–F14, F21–F24).
   **Gate:** use it daily for 2 weeks. If not used → stop; idea failed cheaply.
2. **Later:** F18, F19 (privacy or spreadsheet need).
3. **Later still:** F20 (only if PWA backup friction hurts).

## 7. Success metrics
- Used on ≥12 of 14 days in the gate period
- Zero data loss events
- Export → import on a second device restores 100% of records
