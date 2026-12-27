# AGENTS.md — Clio.UA 3.0 Engineering & Design Constitution

You are building **Clio.UA 3.0** (`history-quests.vercel.app`, `history-platform/quest-app`), a world-class Ukrainian EdTech platform for History, Civic Education, and Art.
**Stack:** React + Vite + TypeScript + Tailwind CSS + Supabase (PostgreSQL, RPC, RLS) + Vercel.

Every UI change and feature MUST meet the quality bar of **Brilliant.org**, **Duolingo**, **Linear**, and **Kahoot**.

---

## 1. Design System (Zero "Frankenstein UI")
- **Unified Theme:** Strictly cohesive Dark Emerald / Slate aesthetic across the ENTIRE app (header, cards, modals, and bottom navigation). NEVER mix a white/light header or light bottom bar with dark content cards.
  - App Background: `#060E0B`
  - Surface / Cards: `#0D1915` with subtle border `border-emerald-500/15`
  - Primary Accent: Warm Amber Gold (`#F59E0B` / `amber-400`) — ONLY for the single primary action, active states, and elevation/honesty highlights.
  - Secondary Accent: Emerald (`#10B981` / `emerald-400`) — for progress, streaks, and success states.
  - Text: Crisp `#F8FAFC` (primary), `#94A3B8` (secondary).
- **Iconography:** Use **`lucide-react`** exclusively (consistent `strokeWidth={1.75}`). **NEVER** use system emojis (📚, 🏔️, 🔥, 🎨, ⛺) in navigation bars, buttons, headers, or UI chrome.
- **Visual Hierarchy (Rule of 1):** One primary action per screen. Generous whitespace. No cluttered borders, nested capsules, or decorative noise.

---

## 2. Mobile-First (Duolingo) vs. Projector-First (Kahoot)
Never squeeze a desktop/projector layout onto a phone screen. Build two intentional layouts:
- **Mobile (`< 768px`):**
  - Progression/Map view MUST default to a clean, thumb-friendly **vertical progression path** (Duolingo-style nodes from Station 1 to Station 6), NOT a clipped horizontal image.
  - Never put fixed heights (`min-h-[420px]`) on `aspect-video` images.
  - Interactive 3D Map on mobile is accessed via a dedicated button using **`react-zoom-pan-pinch`** (native pinch-to-zoom & pan, no brittle custom CSS zoom/rotation hacks).
- **Desktop & Classroom Projector (`16:9` mode):**
  - High contrast, zero visual clutter, readable from the back of the classroom (minimum `24px–28px` for key headings/metrics).
  - Full-bleed 3D map (`/clio-world/world-map-16x9.jpg`) with crisp, legible station markers.

---

## 3. Product & Pedagogical Rules (Non-Negotiable)
- **No Class Parallels:** Never add A/B class splits (school has single classes 5–11).
- **Student Auth:** Preserve 4-digit hidden PIN + "Remember Device" + anti-sabotage logic.
- **5-Tab Student Navigation:** Завдання, Карта, Вогнище, Майстерня, Мій Намет.
- **Anti-Toxic Elevation:** Elevation (`elevation_m`) NEVER decreases. Base formula: `20 m` guaranteed + up to `80 m` for accuracy, multiplied by Honesty Multiplier (`×1.2` / `×1.0` / `×0.5`).
- **24-Hour Rematch:** 1 retry within 24h; awards only the positive delta (`MAX(0, new - prev)`).
- **UI Language:** All user-facing text must be natural, concise Ukrainian.

---

## 4. Engineering Guardrails
- **Do Not Break Existing Flows:** Never alter existing 12-point grading storage, working quests, or Supabase RLS policies without explicit instruction.
- **Use Proven Libraries:** Prefer lightweight industry standards (`lucide-react`, `react-zoom-pan-pinch`) over fragile custom CSS/JS workarounds.
- **Offline & Weak-Network Resilience:** Assume students may have slow mobile internet or air-raid interruptions. Always handle loading/error states gracefully without losing progress.
- **Definition of Done:** Always run `npm run build` and verify zero TypeScript or Vite build errors before completing any task.
