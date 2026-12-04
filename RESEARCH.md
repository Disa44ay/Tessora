# Research

Date: 2026-11. Sources are mostly store listings / developer posts; features were not independently tested except Clatri (installed by user: **paid**).

## 1. Existing apps
| App | Covers | Gap vs this app |
|---|---|---|
| Clatri (Android) | Habits, expenses, journal, planner, reminders via chat | **Paid** (verified). Offline/export not yet checked |
| Mneme (iOS) | Open source, on-device, sentence → Calendar/Finance/Health | iPhone only (Apple Intelligence); no tasks/habits |
| OpenHabitTracker | Habits, tasks, notes; local; optional self-hosted sync | No money, no natural-language input |
| Mindwtr | Open-source, local-first GTD quick capture | Tasks only |
| Memex | Open-source, local-first, AI organizes captures | Journal only |
| WalletGPT / LedgerTalk / Mona | "Lunch $12" → logged | Money only, closed, cloud AI |
| Obsidian + plugins (Tare Money, Habitify) | Local plain-text money/habits | No auto-filing, clunky on mobile, Obsidian not open source |

**Conclusion:** no free + open-source + offline app covers tasks + notes + money (incl. loans) + habits + goals + natural-language filing. Unique angles: Banglish input, any country's currency, loans as a first-class type, zero server.

**Still to check on Clatri:** works in airplane mode? Data export? Account required? Play Store "Data safety" section.

## 2. PWA (Progressive Web App) capabilities
A website installable to the home screen, runs full-screen and offline.

| Capability | Phone support |
|---|---|
| Store data on device (IndexedDB, OPFS) | Yes — usually GBs available |
| Ask browser not to evict data (`navigator.storage.persist()`) | Yes |
| Import a user-picked file | Yes |
| Export via download / share sheet | Yes |
| Write to an arbitrary folder automatically | **No** on mobile |
| Survive "clear browser data" | **No** → backups required |
| iOS storage | Installed home-screen apps reportedly exempt from Safari's 7-day purge; still the weakest platform |

Escape hatch: wrap same code with **Capacitor** → Android APK with real file access (auto-backup to Syncthing folder).

## 3. On-device AI in the browser
Libraries (open source): **Transformers.js**, **WebLLM**, **wllama** (llama.cpp in WASM). Run via WebAssembly (CPU) / WebGPU (GPU). Model downloads once, cached, then fully offline. PWA can't control RAM; heavy use → OS kills the tab (iOS strictest).

| Option | Download | RAM | Speed (mid phone) | Verdict |
|---|---|---|---|---|
| Tiny classifier (MiniLM-class) | ~20–30 MB | ~100 MB | Instant | **Use** — picks the category |
| Small LLM (~0.5B, quantized) | ~300–400 MB | ~1 GB | 1–5 s/entry | Too heavy for "lightweight" |
| 1B+ LLM | 700 MB+ | 2 GB+ | Slow | No |

**Decision:** tiny classifier decides *type*; rules extract *values* (amounts, times, names) so AI never invents numbers. Model is optional; rules-only fallback always works. Benchmark on the real phone before committing.

## Sources
- https://play.google.com/store/apps/details?id=com.clatri
- https://www.producthunt.com/products/mneme
- https://f-droid.org/en/categories/task/
- https://github.com/dwongdev/Mindwtr
- https://awesome.ecosyste.ms/projects/github.com%2Fmemex-lab%2Fmemex
- https://apps.apple.com/us/app/walletgpt-ai-expense-tracker/id6747127537
- https://apps.apple.com/app/id6757176372
- https://apps.apple.com/us/app/-/id6633413204
- https://forum.obsidian.md/t/tare-money-a-local-first-plain-text-money-tracker-plugin/114566
- https://forum.obsidian.md/t/plugin-habitify-note-based-pure-markdown-habit-metric-tracking-with-heatmaps-and-charts/116666
