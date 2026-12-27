# AGENTS.md — Clio.UA 3.0 Engineering & Design Constitution

You are building **Clio.UA 3.0** (`history-quests.vercel.app`, `history-platform/quest-app`), a calm, crystal-clear Ukrainian EdTech platform for History, Civic Education, and Art.
**Stack:** React + Vite + TypeScript + Tailwind CSS + Supabase (PostgreSQL, RPC, RLS) + Vercel.

Every UI change and feature MUST meet the readability and simplicity bar of **Duolingo**, **Brilliant.org**, and **Linear**.

---

## 1. Design System (Light-First + Soft Dark Toggle)
- **Light Theme (DEFAULT):**
  - App Background: `#F6F8F7`
  - Surfaces / Cards / Header / Bottom Nav / Modals: `#FFFFFF`, subtle border `border-slate-200`, soft shadow `shadow-sm`
  - Primary Text: `#0F172A` (`text-slate-900`)
  - Secondary Text: `#475569` (`text-slate-600`)
  - Primary Accent: `emerald-600` (primary buttons & completed states)
  - Progress / Highlight Accent: `amber-600` (elevation, streaks, stars)
- **Soft Dark Theme (via 1-click `Sun` / `Moon` toggle saved in `localStorage` key `clio_theme`):**
  - App Background: `#0F172A` (`slate-900`) — NEVER harsh black `#060E0B`
  - Surfaces / Cards / Menus / Modals: `#1E293B` (`slate-800`), border `border-slate-700`
  - Primary Text: `#F8FAFC` (`text-slate-50`)
  - Secondary Text: `#CBD5E1` (`text-slate-300`) — **NEVER use dark or muted green text on dark backgrounds!**
  - Accents: `emerald-500`, `amber-400`
- **Iconography:** Use **`lucide-react`** exclusively (`strokeWidth={1.75}`), minimally and purposefully. **NEVER** use system emojis in navigation bars, buttons, headers, or UI chrome.

---

## 2. Zero Clutter (3-Second Rule)
Every screen must be immediately understandable within 3 seconds:
- **Student Bottom Navigation — EXACTLY 3 Tabs:**
  1. `Завдання` (`BookOpen`) — clean segmented hub: `Уроки` | `Розминки` | `Ігри`.
  2. `Прогрес` (`Mountain`) — vertical 6-station path + `3D-карта` button.
  3. `Профіль` (`User`) — character card (with modal picker), 2 key metrics (`Висота`, `Серія`), completed topics list.
- **Clean Card Rule (max 3 elements):** Topic/task title + compact status/score badge + 1 action button (`Почати` / `Перепройти`). No long decorative banners behind text, no cluttered tag clouds, no unnecessary descriptions.
- **3D Map Markers:** NEVER place long text plaques over the 3D map image (`/clio-world/world-map-16x9.jpg`). Render ONLY compact circular numbered pins `1`–`6` (`w-8 h-8 rounded-full`) with a tiny count badge when `count > 0`. Clicking a pin opens a clean bottom sheet / modal with the full station name and student list.
- **Strict Role Separation:** NEVER show teacher buttons, links, settings, or editors inside the student interface.

---

## 3. Product & Pedagogical Rules (Non-Negotiable)
- **No Class Parallels:** Never add A/B class splits (school has single classes 5–11).
- **Student Auth:** Preserve 4-digit hidden PIN (SHA-256) + "Remember Device" + 3-attempt / 5-min lock + `session_version`.
- **Anti-Toxic Elevation:** Elevation (`elevation_m`) NEVER decreases. Formula: `20 m` guaranteed + up to `80 m` for accuracy, multiplied by Honesty Multiplier (`×1.2` / `×1.0` / `×0.5`).
- **24-Hour Rematch:** 1 retry within 24h; awards only positive delta (`MAX(0, new - prev)`).
- **UI Language:** All user-facing text must be natural, concise Ukrainian.

---

## 4. Engineering Guardrails
- **Do Not Break Existing Flows:** Preserve existing 12-point grading storage, `LessonPage` (and its 4 lesson skins), working quests, and Supabase RLS policies / RPCs.
- **Use Proven Libraries:** `lucide-react`, `react-zoom-pan-pinch`.
- **No Browser Dialogs:** Never use `alert()`, `confirm()`, or `prompt()`.
- **PIN Security:** Never query or leak `pin_hash` in public student lists or UI.
- **Definition of Done:** Always run `npm run build` and verify zero TypeScript/Vite errors (`BUILD_EXIT=0`).
