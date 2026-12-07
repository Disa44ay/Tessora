# Untitled (name to be decided)

A free, open-source, offline-first personal tracker for habits, money, to-dos and notes, with a dashboard that shows your trends.

Amounts always show as the currency code from your country, then the number: `BDT 500`, `USD 2,200`.

## Pitch
Like Clatri, but free, offline, open source, and your data never leaves your phone.

## Status
- [x] Idea, research, PRD, risk review
- [ ] MVP build
- [ ] 2-week daily-use gate

## Docs
| File | What's in it |
|---|---|
| [PRD.md](PRD.md) | What we're building, requirements, scope, phases |
| [RESEARCH.md](RESEARCH.md) | Competitors, PWA capabilities, on-device AI options, sources (dated record) |
| [RISKS.md](RISKS.md) | Where this fails and the failsafe for each |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Stack, data model, export format, parser spec (maybe later) |
| [FEATURE_ENGINEERING.md](FEATURE_ENGINEERING.md) | Step-by-step recipe for building every feature |
| [DECISIONS.md](DECISIONS.md) | Key decisions and why, so nobody re-argues them |
| [ROADMAP.md](ROADMAP.md) | Step-by-step production plan, from empty folder to release and later phases |

## Core rules (never break)
1. Local-first: works 100% offline, no server required.
2. Free and open source (MIT), no paid dependency.
3. Data is always exportable in a documented format.
4. Every entry is editable. Deleting asks "Confirm delete?" first.
5. Lightweight: gentle on CPU and RAM, installs on any device (D14).
