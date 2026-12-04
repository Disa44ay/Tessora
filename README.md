# Untitled (name to be decided)

A free, open-source, offline-first personal tracker. Type one messy sentence — it files it into the right place.

> "i prepared for exam from 10-2 pm, ankush took loan from me 500 taka"
> → **Activity:** Exam prep, 10:00–14:00 (4h)
> → **Money / lent:** Ankush, BDT 500, unsettled

Amounts always show as the currency code from your country, then the number: `BDT 500`, `USD 2200`.

## Pitch
Like Clatri, but free, offline, open source, and your data never leaves your phone.

## Status
- [x] Idea, research, PRD, risk review
- [ ] MVP build
- [ ] 2-week daily-use gate
- [ ] v1.1 goals & targets

## Docs
| File | What's in it |
|---|---|
| [PRD.md](PRD.md) | What we're building, requirements, scope, phases |
| [RESEARCH.md](RESEARCH.md) | Competitors, PWA capabilities, on-device AI options, sources |
| [RISKS.md](RISKS.md) | Where this fails and the failsafe for each |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Stack, data model, export format, parser spec, test cases |
| [FEATURE_ENGINEERING.md](FEATURE_ENGINEERING.md) | Step-by-step recipe for building every feature |
| [DECISIONS.md](DECISIONS.md) | Key decisions and why, so nobody re-argues them |
| [ROADMAP.md](ROADMAP.md) | Step-by-step production plan, from empty folder to v1.3 |

## Core rules (never break)
1. Local-first: works 100% offline, no server required.
2. Free and open source (MIT), no paid dependency.
3. Data is always exportable in a documented format.
4. Never silently misfile: every parsed entry is confirmable and undoable.
5. Lightweight: core app ~1–2 MB; AI is an optional download.
