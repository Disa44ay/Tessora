# Feature Engineering

How to add or build any feature. Short, direct, follow in order.

## The recipe (every feature)
1. **Need** — Write one line: what user problem does this solve? No problem → don't build.
2. **Check** — Does an existing feature/helper already do it? Reuse it.
3. **Scope** — Write the smallest version that fully works. List what you're skipping.
4. **Data** — Which table? New fields? Add base fields (id, created_at, updated_at, deleted_at). Bump `schema_version` + write migration if the shape changes.
5. **Export** — Make sure new data is included in export and accepted by import.
6. **Test first** — Before touching code, list the corner cases and write failing tests (happy path + edge cases).
7. **Build** — Minimum code to pass the tests. No extra options.
8. **Failsafe** — Can it lose, corrupt or misfile data? Add confirm, undo or snapshot.
9. **Offline check** — Works in airplane mode?
10. **Size check** — Measure bundle size, speed and RAM. Did anything grow without a reason?
11. **Use it** — Use it yourself for 3+ days before the next feature.
12. **Document** — Update PRD (status), ARCHITECTURE (tables/rules), DECISIONS (if a choice was made).

## Definition of done
- [ ] Tests pass, including those of connected parts
- [ ] Committed as one finished module
- [ ] Works offline
- [ ] Included in export/import
- [ ] Undo or confirm for any data change
- [ ] Docs updated

## Build order (MVP)
| Step | Feature | Depends on | Done when |
|---|---|---|---|
| 1 | Project + PWA shell + Dexie DB | — | Installs on phone, opens offline |
| 2 | Base tables + CRUD helpers | 1 | Can add/edit/soft-delete a record |
| 3 | Export / import / snapshots | 2 | Export → wipe → import restores everything |
| 4 | Parser (rules) + tests | — | All acceptance tests in ARCHITECTURE.md pass |
| 5 | Capture box + confirm card | 2, 4 | Type sentence → confirm → saved in ≤2 taps |
| 6 | Lists: Activity, Task, Note, Money, Habit | 2 | Each type viewable + editable |
| 7 | Learn from corrections | 4, 5 | Edit once → same word auto-files next time |
| 8 | Undo + backup reminder banner | 3, 5 | Undo works; banner shows after 7 days |
| 9 | **2-week usage gate** | 1–8 | Used ≥12 of 14 days |

Do step 3 before step 5: protect data before creating lots of it.

## Parser feature engineering (adding a new pattern)
1. Collect 5 real inputs that misfiled (from `source_text` of corrected records).
2. Find the common signal: a word, a number shape, a word order.
3. Add it to the rule table (ARCHITECTURE.md → Rule hints).
4. Add the 5 inputs as test cases.
5. Run all tests — old cases must still pass.
6. If a signal is personal shorthand, prefer the learned dictionary over a new rule.

## Smart-mode classifier (v1.2, only if rules misfile > 10%)
1. **Data:** export corrected records → pairs of (`source_text`, final type). Need ~200+ examples.
2. **Labels:** activity, task, note, money, habit_log. Keep money sub-kind to rules.
3. **Model:** start with a pre-trained tiny multilingual text model; fine-tune or use embeddings + nearest-label.
4. **Evaluate:** hold out 20% of examples; must beat rules-only accuracy, or don't ship it.
5. **Ship:** optional download, cached; benchmark screen on device; rules fallback if it fails to load.
6. **Guard:** model output = type only; amounts/times/names always from regex.
