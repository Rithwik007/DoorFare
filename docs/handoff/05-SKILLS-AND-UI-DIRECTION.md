# DoorFare — Skills to Install and UI / Motion / Graphics Direction

## Part A — Skills and tooling

**Vetting rule (from the project's own supply-chain rule):** third-party skills, plugins and npm packages are untrusted code. Before adopting any: check the official source, read its full `SKILL.md` and any scripts, check the licence, **pin a commit or exact version**, log it in `docs/skills-log.md` (name, source URL, pinned commit/version, licence, date checked, why). Adopt only if it clearly saves time. The author of this handoff could not verify contents of any marketplace beyond what is stated; **you must list and read before installing.**

### Already adopted in the repo
- `verification-before-completion` (obra/superpowers, pinned commit `522986d…`, MIT) in `.agents/skills/`. Keep using it: before claiming any task done, run the real checks and read their output.

### Candidates to look at (verify each; names may differ)
| Need | Candidate | Notes |
|---|---|---|
| Official Anthropic skills | Repository `anthropics/skills`; marketplace command: `/plugin marketplace add anthropics/skills`, then `/plugin install example-skills@anthropic-agent-skills` (and `document-skills@anthropic-agent-skills` for pptx/docx/pdf/xlsx, needed for the pitch deck). **List the bundle contents first** and take only what helps (look for a frontend/design skill, a web-app testing skill using Playwright, a skill-authoring skill). | install command confirmed from the repo README; individual skill names unverified |
| Engineering discipline | `obra/superpowers` (already used once): look at its test-driven-development, systematic-debugging, writing-plans, requesting-code-review, dispatching-parallel-agents skills. Take only the ones that fit; pinned commit. | verify |
| Frontend design quality | A "frontend-design" style skill (distinctive typography, avoids templated look) — the Anthropic example skills include one (verify). | UI task |
| Browser testing | A Playwright-based webapp-testing skill, or just use Playwright directly (dev dependency in `apps/web`). | visual verification loop |
| Skill authoring | A skill-creator skill, to turn repeating DoorFare workflows into reusable project skills. | optional |

### Project skills worth creating yourself (keep them in `.claude/skills/` or `.agents/skills/`)
1. `doorfare-task-workflow` — read roadmap → write decision → tests first → implement → verify → traceability → progress log → commit.
2. `doorfare-honesty-review` — checklist from `00` §4 and `03` §8: golden rule, labels, unknowns shown as Unknown, banner, no coordinates, no zero-for-unknown, scenario labels.
3. `doorfare-ui-visual-check` — build, run, screenshot at desktop and phone widths, inspect, fix overflow/contrast/motion issues.

### Tooling to install (verify versions and licences, pin exact)
- `zod` is already pinned at 4.6.7 (orchestrator only).
- Web app (decision 0012): React, Vite, TypeScript, Tailwind CSS. Check current stable versions and compatibility with Node 24 and TypeScript 5.9.3 on the official sites; pin exact versions.
- Motion library for React (the library formerly named Framer Motion, now published as `motion`; import path `motion/react` — verify current package name, version, licence). Use for layout animations, presence, springs, scroll/gesture. Optional alternatives: GSAP (verify current licence terms), CSS keyframes/View Transitions for the simplest effects.
- Playwright (dev) for visual/behaviour tests and screenshots. Chromium is usually pre-installed in cloud sandboxes; on the user's Windows machine it may need `npx playwright install chromium`.
- Component/test: Testing Library + a DOM environment **only if a decision records it**; the core packages stay on `node:test`.
- Icons: a small, licence-clean icon set (e.g., Lucide) or hand-drawn SVG icons for modes (walk, metro, bus, intercity, transfer). Fonts: **no web fonts from the internet** in offline mode; use a system font stack or bundle a licence-clean font file locally.
- Do **not** add a model SDK (Vercel AI SDK, OpenAI SDK, etc.) without a recorded concrete benefit; the plan is a thin HTTP adapter.

## Part B — UI direction (Milestone 4)

**What the product must feel like:** a calm, precise instrument for a stressful moment (an overnight transfer). Confident, not playful; fast; trustworthy. The delight comes from **motion that explains** (why a connection breaks, what a delay does) and **graphics that make time legible** — not from decoration. The user explicitly wants "cool UI animation with motion and graphics": deliver that, within the honesty rules below.

### Hard UI constraints (from the project's rules)
1. **No geographic maps and no coordinates.** Use a **schematic transit-line diagram** (a route line with stops, like a metro strip map): legs as segments with mode icons, stops as nodes, transfers as junction nodes with a buffer bar.
2. **Never imply live data.** No animated vehicles moving in real time, no "live" badges, no pulsing "tracking" dots unless Milestone 5 simulated traces are clearly labelled "simulated". Persistent banner: **"Private schedule replay · boarding unverified"**.
3. **Every number on screen equals a ledger/tool value** rendered through core formatters or slot rendering; the UI never computes time, money or duration itself. If an animation interpolates (e.g., a slack bar shrinking), the final settled value must be the exact tool value; intermediate frames show no digits that could be misread (animate shape, snap the label).
4. **Unknown stays Unknown** (grey, labelled "Unknown", with the reason) — reporting cut-off, boarding rights, accessible path, seat availability, checkout total. Never show 0 for unknown.
5. **Provenance on every value:** evidence tag (scheduled / estimated / observed / published), source name from the core human-name table, age or "age unknown". Scenario/what-if values carry a visible "what-if" label; adjusted-by-conditions values labelled as assumptions-based.
6. **Deterministic journey card is the source of truth.** The chat is commentary beside it. Replies are rendered from slots; rejected replies fall back to core explanation text (show a subtle "checked answer" marker).
7. **Human-in-the-loop:** locking a leg or replacing the itinerary requires an explicit confirmation sheet showing exact legs, preserved locks, timing and fare consequences; refusal leaves the revision unchanged and shows it.
8. **Accessible and offline-capable:** keyboard navigable, focus visible, ARIA labels for every visual element, contrast ≥ WCAG AA, `prefers-reduced-motion` respected (replace motion with instant state changes and static emphasis), dark and light themes via CSS variables, readable at phone width, no external requests in offline mode.

### Layout
- **Desktop:** split screen. **Left (≈35–40%)**: Copilot panel — conversation, quick what-if controls (arrival-time field, delay chips for +1 s / +5 min / +15 min / +30 min, conditions toggles: luggage, weather select, late-night, walking-pace selector), reply composer, "checked answer" markers. **Right**: Living Journey Canvas.
- **Phone:** tabbed (Journey | Copilot) with the journey as default and a floating "ask" button; confirmation sheets as bottom sheets.

### Journey Canvas components
- **Route strip (hero graphic):** a horizontal/vertical line with leg segments in mode colours, stop nodes, day-boundary marker for the overnight leg (17:30 → 04:37 next day) rendered as a night-gradient segment with a subtle star/moon motif, and a "+1 day" chip. Segment length is **schematic**, not proportional to real duration, except the transfer buffers where bar length encodes slack seconds (documented in a legend).
- **Leg cards:** mode icon, times (from facts), fare with evidence tag, provenance chip, lock toggle (confirmation required), expandable "why" showing the reason code and the core explanation sentence.
- **Transfer gauge:** slack bar with a **cliff marker** at slack+1; fragile (≤ 300 s) transfers get an amber state and a text label (never colour alone); zero slack shows "0 s — one second later breaks it".
- **Delay lab:** the four delay chips (and a free slider that snaps to supported values via tools); selecting one animates the slack bar toward the cliff; when the connection breaks, the bar "snaps", the old bus fades out and the continuation (e.g. 356-M 05:00, gate 05:26:17, +257 s) slides in. Data from `simulateDelays`; never from client math.
- **Conditions panel:** toggles change the adjusted allowance; show original vs adjusted walk/allowance as a before/after bar; labelled "assumed rule" with a link to the assumptions table.
- **Score panel:** verdict, score (0–100) as a **gauge with banded ceilings** (blocked 25 / needs evidence 60 / advisories 90 / admissible 100), named conflicts with affected legs, missing-evidence list, "acknowledge unknown" control (explicit, per journey).
- **Fare ledger:** priced total with the **evidenceQuality badge** (`indicative only`), per-leg rows, unpriced legs listed, never zero for unknown; "No checkout total is known".
- **Discrepancy alert:** the 04:30 vs 04:37 case as a small two-marker timeline showing the 7-minute gap and "planning uses the later time, 04:37".
- **Unknowns strip:** the list of unknowns, always visible.
- **Recovery view (Tasks 19–20):** ranked proposals as cards; locked legs drawn with a padlock and a rigid outline that never moves; "no change needed, X s slack" state.
- **Progress view (M5, optional):** simulated-trace playback with a clear "simulated" watermark.

### Motion language
- Principle: **motion explains cause and effect** (delay → slack shrinks → cliff → continuation). Duration 150–450 ms, ease-out/spring with small overshoot only for confirmations; stagger lists subtly; no looping decorative animation except the quiet route-line "draw-in" on first load.
- **Signature moments:** (1) route-line draw-in with stops popping in sequence; (2) arrival-edit "scrub": changing the what-if time slides the connection markers, cross-fading bus choices (layout animations); (3) cliff snap on delay; (4) lock "latch" micro-animation after explicit confirmation; (5) score gauge sweep to its settled value; (6) night leg gradient shift as the timeline crosses midnight.
- Implementation: Motion's layout animations, `AnimatePresence`, shared layout IDs; SVG `pathLength` for the route draw-in; CSS variables for theming; GPU-friendly transforms/opacity only; no layout thrash; test with `prefers-reduced-motion`.
- **Graphics:** inline SVG icons and illustrations (metro, bus, walking figure, night moon, padlock, gauge). No raster images, no stock photos, no company logos, no real-brand marks. Optional subtle background texture generated in CSS/SVG. A 3D scene (Three.js) is **not** recommended: it inflates the offline bundle and adds nothing to trust; only consider it as an optional lazy-loaded flourish with a recorded size budget.

### Visual identity
Deep ink-navy and off-white with **one** accent colour (teal or amber — pick one and keep it), a second neutral for "planned/unknown" states, semantic colours for feasibility (green/amber/red always paired with icons and text). System font stack or one bundled licence-clean font. Generous whitespace, consistent grid, left-aligned text. Dark theme first-class.

### Technical shape (decision 0012)
- `apps/web`: React + Vite + TypeScript + Tailwind; state via a small store (React context/reducer is enough); data through the API boundary (Task 23) or an in-process adapter in offline mode.
- **Offline mode:** reuse the proven technique (TypeScript-compiler emit + inline module table, or a Vite single-file build — verify any plugin's licence and pin) so a single HTML file runs from disk with zero network requests, as `demo/doorfare.html` does today (145,956 bytes). Record a size budget in a decision and enforce it with a test.
- Tests: component/behaviour tests with a DOM env **if recorded in a decision**; Playwright for end-to-end and screenshots at 1440×900 and 390×844; a test that visible values equal ledger values for the five arrival scenarios; accessibility checks (axe-core or equivalent, pinned); a test that fails on any external URL or `fetch` in the offline build; reduced-motion test.
- **Visual verification loop (mandatory):** after each UI change, build, run, screenshot, *look at the screenshots*, fix, repeat. Keep the final screenshots under `docs/evidence/ui/` (no coordinates, no private data).

### UI task breakdown (inside roadmap Tasks 23–25)
1. Design tokens, theme, typography, icon set, motion presets; storybook-less "gallery" page for components.
2. Journey canvas read-only from recorded data (route strip, leg cards, unknown strip, banner) — first visible win.
3. Copilot panel with scripted provider; slot-rendered replies; checked-answer marker; deterministic card alongside.
4. What-if controls + delay lab + conditions panel wired to tools; cliff animations.
5. Score panel, fare ledger, discrepancy alert.
6. Confirmation sheets and lock flow (R31).
7. Recovery view (after Tasks 19–20).
8. Offline build + budgets + accessibility + screenshots + README demo script.

### Demo script for the guide (write it into `docs/demo-script.md` when the UI works)
1. Open the app; show the recorded journey and the banner/unknowns.
2. Ask: "What if I reach Kempegowda at 04:30?" → recalculated plan; explain the 04:45 bus becoming catchable.
3. Ask about 04:30:01 → one second breaks it.
4. Use the delay lab on the recorded plan: +5 min breaks the 04:55 connection → 356-M 05:00, gate 05:26:17.
5. Toggle luggage + rain + late-night → the 04:55 bus is already unreachable; show the continuation.
6. Show the score panel, acknowledge the unknown cut-off, show the verdict change.
7. Lock the intercity leg through the confirmation sheet; decline once first and show the revision unchanged.
8. Cut the network (DevTools offline) and show the app still works; show zero requests.
Tell the guide plainly: schedule replay on one corridor; no live data, no bookings, no seat availability.
