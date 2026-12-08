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
8. **Failsafe** — Can it lose or corrupt data? Add a confirm or a snapshot.
9. **Offline check** — Works in airplane mode?
10. **Size check** — Measure bundle size, speed and RAM. Did anything grow without a reason?
11. **Use it** — Use it yourself for 3+ days before the next feature.
12. **Document** — Update PRD (status), ARCHITECTURE (tables/rules), DECISIONS (if a choice was made).

## Definition of done
- [ ] Tests pass, including those of connected parts
- [ ] Committed as one finished module
- [ ] Works offline
- [ ] Included in export/import
- [ ] "Confirm delete?" before any delete; every entry editable
- [ ] Docs updated

## Build order (MVP)
| Step | Feature | Depends on | Done when |
|---|---|---|---|
| 1 | Project + PWA shell + Dexie DB | — | Installs on phone, opens offline |
| 2 | Base tables + CRUD helpers | 1 | Can add/edit/soft-delete a record |
| 3 | Export / import / snapshots | 2 | Export → wipe → import restores everything |
| 4 | Habit grid | 2, 3 | Add a row, tick today and past days |
| 5 | Money + categories | 2, 3, 4 | Save as income or expense, edit later |
| 6 | To-dos | 2, 3, 4 | Missed one shows "not done" |
| 7 | Notes | 2, 3, 4 | Add, search, edit, delete |
| 8 | Dashboard | 4, 5 | Totals match a hand count |
| 9 | Backup reminder banner | 3 | Banner shows after 7 days |
| 10 | Design (skin) | 4–9 | You approve the look on your phone |
| 11 | **2-week usage gate** | 1–10 | Used ≥12 of 14 days |

Do step 3 before steps 4–7: protect data before creating lots of it.

## Maybe later: parser (not in v1, D17)

### Parser feature engineering (adding a new pattern)
1. Collect 5 real inputs that misfiled (from `source_text` of corrected records).
2. Find the common signal: a word, a number shape, a word order.
3. Add it to the rule table (ARCHITECTURE.md → Rule hints).
4. Add the 5 inputs as test cases.
5. Run all tests — old cases must still pass.
6. If a signal is personal shorthand, prefer the learned dictionary over a new rule.

### Smart-mode classifier (only if rules misfile > 10%)
1. **Data:** export corrected records → pairs of (`source_text`, final type). Need ~200+ examples.
2. **Labels:** activity, task, note, money, habit_log. Keep money sub-kind to rules.
3. **Model:** start with a pre-trained tiny multilingual text model; fine-tune or use embeddings + nearest-label.
4. **Evaluate:** hold out 20% of examples; must beat rules-only accuracy, or don't ship it.
5. **Ship:** optional download, cached; benchmark screen on device; rules fallback if it fails to load.
6. **Guard:** model output = type only; amounts/times/names always from regex.
