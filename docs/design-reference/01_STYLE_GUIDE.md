# Tessora — Visual Style Guide ("Porcelain & Sapphire")

This bundle contains everything needed to refresh the overall look and feel of **Tessora** without changing how the existing app works. There are no code snippets or technical rules here—only pure visual direction, colors, typography, surfaces, illustration guidelines, tone, and the 7 finalized desktop + iPhone reference mockups.

---

## 1. Visual Direction & Mood

- **Theme Name:** Porcelain & Sapphire
- **Character:** Cool architectural minimalism paired with quiet, Apple-inspired clarity. Calm, unhurried, airy, and private—never loud, neon, cluttered, or rustic.
- **Zero Warm Cream / Beige:** Keep every background and surface strictly in cool porcelain, white, and silver-gray tones. Avoid cream, parchment, sepia, beige, terracotta, or forest-green tints.
- **Lighting & Depth:** Flat, soft ambient depth achieved through crisp hairline borders and subtle tonal contrast rather than heavy drop shadows or glossy gradients.

---

## 2. Color Palette

| Color Name | Hex | Role | Where It Appears |
| :--- | :--- | :--- | :--- |
| **Porcelain Mist** | `#F4F5F7` | App Canvas | Main page background behind cards on both desktop and phone |
| **Crisp Card White** | `#FFFFFF` | Elevated Surface | Primary content cards, forms, panels, and navigation surfaces |
| **Hairline Border** | `#E2E5EB` | Subtle Edge | Card borders, section dividers, and table/list separators |
| **Pill / Track Surface** | `#ECEEF2` | Neutral Fill | Segmented nav track, subtle badges, and empty progress tracks |
| **Illustration Backing** | `#E5E8EF` | Graphic Backing | Soft geometric circles and rounded shapes behind spot illustrations |
| **Dashed Slot Surface** | `#FAFBFD` | Placeholder Fill | Empty day-one slots, upload dropzones, and starter template cards |
| **Dashed Slot Border** | `#CBD1DC` | Placeholder Edge | Dashed outlines around empty rows, priority slots, and dropzones |
| **Obsidian Graphite** | `#141619` | Primary Action | Primary buttons and the active desktop navigation pill |
| **Obsidian Hover** | `#252930` | Action Hover | Subtle hover darkening on primary buttons |
| **Dark Slate Ink** | `#181B20` | Primary Ink | Headings, wordmark, key numbers, primary text, and illustration strokes |
| **Secondary Ink** | `#4B5262` | Secondary Ink | Subheadings, form labels, inactive nav items, and supporting copy |
| **Muted Helper Ink** | `#5F6778` | Helper Ink | Captions, dates, placeholder labels, and quiet metadata |
| **Electric Sapphire** | `#2563EB` | Brand Accent | Active day dot, mobile active tab, focus ring, small links, and tiny illustration accents |

*Hover Accent Wash:* Use a whisper-light translucent tint of Electric Sapphire on subtle interactive highlights and template actions. Keep overall color balance predominantly neutral (porcelain, white, graphite) so sapphire feels intentional and calm.

---

## 3. Typography & Hierarchy

- **Display & Headings — `Newsreader` (Medium, 500):**
  - Used for the `Tessora` wordmark and top-level page titles.
  - Slightly tight, balanced letter spacing for a refined editorial presence.
- **UI & Body — `Inter` (Regular 400, Medium 500, SemiBold 600):**
  - Used for navigation pills, buttons, cards, metrics, form labels, input fields, captions, and body copy.
- **Visual Contrast & Hierarchy:**
  - Keep titles unmistakably distinct from card labels and helper text through size and weight—not loud colors.
  - Maintain clear, comfortable readability across all primary, secondary, and muted text tones.

---

## 4. Copy & Microcopy Style

- **Warm & Human-Centered:** Plain, reassuring everyday language rather than technical phrasing.
- **No Decorative Punctuation:**
  - Never wrap button labels in brackets (use `Get Started`, never `[ Get Started ]`).
  - Never end headings with trailing dashes (use `Start Fresh`, never `Start Fresh —`).
- **Quiet Privacy Tone:** Keep trust and empty-state notes calm, reassuring, and concise.
- **Clean Currency Visual:** Pair currency codes directly beside figures without decorative symbols (for example, `BDT 0`).

---

## 5. Surfaces, Shapes & Touch Feel

- **Card Geometry:** Softly rounded cards (~14px visual radius feel) with crisp thin hairline borders and no heavy shadows.
- **Inner Slots & Inputs:** Slightly tighter rounded corners (~10px feel) for inputs, buttons, and dashed empty-state placeholders.
- **Pills & Status Badges:** Full pill shapes for desktop segmented navigation, status badges, and one-tap starter chips.
- **Spacious Rhythm:** Generous internal padding and open gaps between cards so screens feel calm and uncrowded on both desktop and phone.
- **Tactile & Accessible Feel:** Tall, comfortable touch-friendly button/input heights and generous square icon targets; subtle press-down feedback on tap; crisp Electric Sapphire focus ring on keyboard navigation; calm, understated transitions.

---

## 6. Spot Illustrations & Iconography

- **Style:** Minimalist monoline spot illustrations using uniform thin strokes in Dark Slate (`#181B20`).
- **Spot Accent:** Electric Sapphire (`#2563EB`) appears only as a small intentional highlight inside each illustration (such as a compass needle, bookmark tip, or check mark).
- **Backing Shapes:** Soft cool geometric circles or rounded panels in Illustration Backing (`#E5E8EF`) sit loosely behind the line art.
- **Icons:** Matching thin-stroke monochrome line icons for top utility icons and mobile bottom-bar tabs—never use emojis.

---

## 7. Responsive Layout & Navigation Look

- **Desktop (Wide Screen):**
  - Sticky top header with the `Tessora` serif wordmark on the left, a centered rounded segmented pill navigation bar (`Today`, `Habits`, `Money`, `To-dos`, `Notes`) with an Obsidian active pill, and a right-aligned quiet status pill paired with a square Settings gear icon button.
  - Subtle full-width status bar resting quietly beneath the header.
  - Airy two-column card grids (and a balanced 4-card metric strip on the Dashboard).
- **Mobile (Phone Screen):**
  - Compact top header (`Tessora` wordmark on the left, status pill and Settings gear icon on the right).
  - Clean single-column stacked cards with comfortable breathing room at the bottom so nothing collides with navigation.
  - Fixed 5-tab bottom navigation bar (`Today`, `Habits`, `Money`, `To-dos`, `Notes`) with crisp line icons and the active tab highlighted in Electric Sapphire (`#2563EB`).
- **Clean Platform Cues:** Only display subtle helper cues where they look natural for the user's device, keeping desktop and phone surfaces free of clutter or disabled-looking controls.

---

## 8. Pressure-Free Day-One Look (Empty States)

Empty pages should never feel like blank voids or unfinished placeholders. Every screen stays visually welcoming even with zero entries by combining:
1. **Baseline summary cards** displaying calm starting metrics and empty progress tracks.
2. **Dashed empty-slot scaffolds** (`#FAFBFD` fill with `#CBD1DC` dashed border) showing the clean rhythm of upcoming entries.
3. **Minimalist monoline spot illustrations** in Dark Slate + Electric Sapphire + Mist Silver backing.
4. **One-tap starter chips or template cards** that look light, inviting, and easy to explore.

---

## 9. Finalized Reference Mockups (`reference_images/`)

Every mockup pairs **desktop (macOS Safari)** on the left with **mobile (iPhone)** on the right:

1. **`reference_images/01_welcome_onboarding.jpg`** — *Welcome & Onboarding*
   - Two-column airy layout on desktop (stacked on phone): serif `Tessora` title, quiet tagline, 4-piece stationery & sapphire-compass illustration, and privacy note on the left; **Start Fresh** card (selector + Obsidian `Get Started` button) and **Restore Data** card (dashed JSON dropzone) on the right.
2. **`reference_images/02_today_dashboard.jpg`** — *Today / Dashboard*
   - Top 4-card baseline strip (`Habits` with 7-day dot strip and active day in sapphire, `Money`, `To-dos`, `Notes`), followed by a balanced 2×2 card grid: **Daily Habits** (with starter chips), **Money Snapshot** (zero-baseline tracks), **Today's Focus** (3 numbered dashed priority slots), and **Quick Scratchpad** (lined quiet writing card).
3. **`reference_images/03_habits.jpg`** — *Habits*
   - Calm month switcher alongside the Obsidian `+ New Habit` button, 3 baseline metric cards, and a split **Habit Matrix & Starter Rituals** card with dashed template rows on the left and a calendar/compass illustration + starter ritual chips on the right.
4. **`reference_images/04_money.jpg`** — *Money*
   - Pinned **Quick Entry** card on the left with crisp inputs and distinct primary/secondary action buttons; right side with separate **Income** and **Expense** summary cards, subtle **Category Baseline** zero-progress bars, and a chronological ledger with dashed empty rows.
5. **`reference_images/05_todos.jpg`** — *To-dos*
   - Clean **New To-do** composer on the left; three clearly stacked queue cards on the right (**Pending · Earliest Due First**, **Not Done · >24h Overdue**, and **Done**) styled with soft dashed empty priority slots.
6. **`reference_images/06_notes.jpg`** — *Notes*
   - Full-width quiet search bar across the top, lined **New Note** composer on the left, and **Saved Notes** on the right featuring 3 dashed starter template cards (**Daily Reflection**, **Meeting & Class Notes**, **Project Scratchpad**) with subtle Electric Sapphire template actions.
7. **`reference_images/07_settings_diagnostics.jpg`** — *Settings & Device Diagnostics*
   - Balanced 2×2 card grid featuring **Region & Currency**, **Backup & Device Sync** (paired Obsidian action buttons), **In-App Daily Snapshots**, and **Device Diagnostics** with a clean 14-day activity dot strip accented in Electric Sapphire.

Also included at the root of this bundle:
- **`03_STYLE_PALETTE_CARD.png`** — Quick one-page visual swatch, typography, control, and illustration reference sheet.
- **`04_ALL_SCREENS_OVERVIEW.png`** — Side-by-side contact sheet previewing all 7 finalized screens together.
