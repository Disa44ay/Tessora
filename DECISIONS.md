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
