# Risks & Failsafes

Ranked by how likely each is to kill the project.

| # | Risk | Why it happens | Failsafe (built in) |
|---|---|---|---|
| 1 | Abandoned in 3 weeks | Logging friction > 5 s; scope too big | Capture box is the home screen; ≤2 taps; 2-week usage gate before building more |
| 2 | Loans counted as spending | "Ankush took loan 500" ≠ expense | Money kinds: expense/income/lent/borrowed; spending totals use `expense` only |
| 3 | Done-activities counted as tasks | "Prepared for exam 10–2" is past work | Separate Activity log type |
| 4 | Parser fails on real Banglish/typos | Rules written in English | Banglish verb list + Bangla digits; learn-from-corrections dictionary; optional tiny classifier |
| 5 | Phone lost = all data gone | Local-only; manual export forgotten | One-tap share backup; red banner if last backup > 7 days |
| 6 | Data corrupted / bad edit | Bugs, mistakes | Daily internal snapshot, keep 7, restorable |
| 7 | Bad import wipes data | Malformed / wrong file | Validate schema → snapshot → atomic transaction → undo |
| 8 | Browser data evicted or cleared | Low disk, iOS policy; clearing site data on Android or PC likely wipes app storage; on iPhone the home-screen app most likely survives clearing Safari (test on a phone) | Storage folder (F23) where supported: files survive a clear, user picks the folder again; keep rotated older files; `storage.persist()` on every launch; exports. Snapshots (F12) inside app storage do not survive a clear |
| 9 | Money rounding errors | Floats (0.1+0.2) | Store integer minor units; format only on display |
| 10 | Old backup won't import | Schema changed | `schema_version` + migration per version |
| 11 | AI invents numbers | LLM hallucination | AI only classifies type; regex extracts amounts/times |
| 12 | AI model crashes weak phone | RAM limits | Model optional; rules-only fallback; on-device benchmark screen |
| 13 | iPhone "free" breaks | Native iOS needs $99/yr | Ship as PWA, not native |
| 14 | Privacy (unlocked phone) | Finances visible | Optional PIN lock (v1.2) |
| 15 | Silent misfile | Wrong auto-classification | Confirm card + undo + `source_text` kept on every record |
| 16 | Mixed currencies summed | User travels or changes country | Every money row stores its `currency`; totals and balances are per currency; no conversion |
| 17 | Wrong currency on an entry | Shared words like `$` or `rs` | Resolve to the user's currency when it uses that word; confirm card shows the currency code before saving |

## Ambiguity rules (decided, don't re-debate)
- "10-2 pm" → 10:00–14:00. If start > end and only end has am/pm, start is in the other half of day.
- No am/pm and start > end → assume start AM, end PM.
- Amount with no currency word but a money verb → the user's currency (from their country).
- Unknown clause → Note (never guess Money).
| 18 | Import merge drops an edit | Device clocks drift; the same record edited on two devices between imports | Choose the merge clock before coding (ROADMAP 0.1); snapshot before every merge; tests with skewed clocks |
| 19 | No storage folder on iPhone | Safari has no folder picker | App storage plus backup reminder and share-sheet export; native app only if this is not enough |
