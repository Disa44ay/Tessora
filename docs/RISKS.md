# Risks & Failsafes

Ranked by how likely each is to kill the project.

| # | Risk | Why it happens | Failsafe (built in) |
|---|---|---|---|
| 1 | Abandoned in 3 weeks | Logging friction > 5 s; scope too big | Logging takes a few taps; 2-week usage gate before building more |
| 2 | Loans counted as spending | "Ankush took loan 500" ≠ expense | Not in v1: no loan kinds (D19). If added later, spending totals use `expense` only |
| 3 | Done-activities counted as tasks | "Prepared for exam 10–2" is past work | Not in v1: no activity log (D18) |
| 4 | Parser fails on real Banglish/typos | Rules written in English | Not in v1: no parser (D17) |
| 5 | Phone lost = all data gone | Local-only; manual export forgotten | One-tap share backup; red banner if last backup > 7 days |
| 6 | Data corrupted / bad edit | Bugs, mistakes | Daily internal snapshot, keep 7, restorable |
| 7 | Bad import wipes data | Malformed / wrong file | Validate schema → snapshot → atomic transaction |
| 8 | Browser data evicted or cleared | Low disk, iOS policy; clearing site data on Android or PC likely wipes app storage; on iPhone the home-screen app most likely survives clearing Safari (test on a phone) | Storage folder (F23) where supported: files survive a clear, user picks the folder again; a current and a previous backup file, a damaged file kept aside with a problems report (D51, D52); `storage.persist()` on every launch; exports. Snapshots (F12) inside app storage do not survive a clear |
| 9 | Money rounding errors | Floats (0.1+0.2) | Store integer minor units; format only on display |
| 10 | Old backup won't import | Schema changed | `schema_version` + migration per version |
| 11 | AI invents numbers | LLM hallucination | Not in v1: no AI (D17) |
| 12 | AI model crashes weak phone | RAM limits | Not in v1: no AI (D17) |
| 13 | iPhone "free" breaks | Native iOS needs $99/yr | Ship as PWA, not native |
| 14 | Privacy (unlocked phone) | Finances visible | Optional PIN lock (later) |
| 15 | Silent misfile | Wrong auto-classification | Not in v1: no automatic filing (D17). Edit in place covers mistakes |
| 16 | Mixed currencies summed | User travels or changes country | Every money row stores its `currency`; totals are per currency; no conversion |
| 17 | Wrong currency on an entry | Shared words like `$` or `rs` | Not in v1: nothing is parsed; entries use the default currency |
| 18 | Import merge picks the wrong copy | Device clocks drift, so "newest `updated_at`" can be wrong, and the older copy is dropped (D39), except for a note edited on both devices, which keeps both versions (D100); the same record edited on two devices between imports | Recovery from the in-app snapshots (one per day, last 7 kept; the copy taken before an import replaces that day's, D46); times are UTC to the millisecond; a change is always later than the version it was made from (D103); tests with skewed clocks |
| 19 | No storage folder on iPhone | Safari has no folder picker | App storage plus backup reminder and share-sheet export; native app only if this is not enough |
| 20 | Safari deletes a site's data after 7 days | WebKit deletes all script-writable storage, IndexedDB included, after 7 days of Safari use without interaction on the site; home-screen apps are exempt (WebKit tracking-prevention page, read 2026-12-07) | iPhone users are asked to add the app to the home screen before entering data (D36); "Last exported" line and 7-day banner; restore with "Existing user" |
| 21 | Safari tab and home-screen app hold separate data | WebKit isolates home-screen app data from Safari | Export from the tab, add to the home screen, then "Existing user" and choose the file (D36); the iPhone first-run hint (D15) |
| 22 | Android folder permission lapses | Confirmed on a real phone (Infinix X663, Android 12, Chrome 158, 2026-12-10): Chrome lets the page write to the chosen folder only until the page is reloaded or Chrome is closed, in a browser tab and in the installed app alike. Installing the app does make storage persistent (`persisted()` is true). On 2026-12-13 a reload kept the permission on the same phone while a second tab of the site was open, so "until the page is reloaded" is not settled. Chrome's blog says installed apps keep permission, but that is described for desktop; an install from the real HTTPS address was not tested, because the Chromium source switches persistent permission off on Android (D57) | "Reconnect folder" button in Settings; the app's own data is saved at once, and the folder copy catches up after the tap; the current and previous files stay in the folder (D57) |
| 23 | Moving hosts empties every app | Browser data belongs to one site address, so a move from github.io to another domain starts every user empty | Users restore from their backup file with "Existing user"; keep the address stable once published; the manifest `id` is `/Tessora/` (D37) |

## Parser ambiguity rules (maybe later, not in v1)
- "10-2 pm" → 10:00–14:00. If start > end and only end has am/pm, start is in the other half of day.
- No am/pm and start > end → assume start AM, end PM.
- Amount with no currency word but a money verb → the user's currency (from their country).
- Unknown clause → Note (never guess Money).
