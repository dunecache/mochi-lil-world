# Calm HUD Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Declutter the walking HUD: a compact top-left status strip, a collapsible map plus one menu, and caretaking moved into a compact Mochiko cluster and directly into the care panel.

**Architecture:** Extract the new top-right menu into `src/world/IslandMenu.tsx` and the expandable care action cluster into `src/world/MochikoActions.tsx`, both controlled by `src/world/IslandUI.tsx` (which owns the Escape/P guards and state). Add per-row action buttons to `src/world/CarePanel.tsx`. No store, save, game-logic, or asset changes.

**Tech Stack:** TypeScript, React 19, Zustand 5, Tailwind utility classes; verification with `tsc -b`, Vitest, `pnpm build`.

**Spec:** `docs/superpowers/specs/2026-12-26-hud-cleanup-design.md`

## Global Constraints

- Work on branch `arena/bf587e08-mochi-lil-world` only; never commit to `main`.
- No gameplay, store, save, care-rule, Softness, economy, copy-in-dialogs, or asset changes; no new dependencies.
- Keep every existing keyboard shortcut (F, E, G, P, Slash, Space, R, Escape) unchanged.
- Every button that was reachable before must stay reachable, possibly one tap deeper; touch parity for Share berry is required.
- Preserve existing `panel`, `key`, `coral-btn`, `[--edge/--face/--rim]` styling and z-layering (`pointer-events-none` root, `pointer-events-auto` controls).
- Accessibility: toggles use `aria-expanded`; dialogs use `role="dialog" aria-modal="true"` + labelled heading + focused close button; Escape unwinds one visible layer at a time; P does nothing while menu/care panel/cluster is open.
- `lint` is unavailable on this Android environment (`oxlint` SIGILL); verify with `pnpm exec tsc -b`, `pnpm exec vitest run`, `pnpm build`.

## Review Focus

- **Touch-only player completing care:** every action moment (kiss, carry, berry, flower) is reachable via the Mochiko cluster and via the care panel; Share berry stays enabled when `inventory > 0`, disabled with clear text (`Need a berry`) when empty. Pinned by Task 2/3 implementation checklist + manual check.
- **Keyboard parity:** shortcuts still work while walking, P is ignored while menu/care panel/cluster is open, and Escape closes the top-most overlay first. Pinned by Task 1/2 guard checklist + manual check.
- **Moved tools still reachable:** Star Book, Journal, Wardrobe, Graphics quality, Pause/Resume, Character sheet (`#sheet`) all work from the `☰` menu; "Cottage door is open" still appears when unlocked. Pinned by Task 1 checklist + manual check.
- **Desktop map regression:** map is now closed by default on desktop too and toggles open/closed without blocking scene clicks. Pinned by Task 1 checklist + manual check.
- **Narrow-phone layout:** 4-item top strip + map/menu buttons fit without overlap; expanded Mochiko cluster stays in the viewport above the toggle and doesn't cover the joystick; UnlockToast/IdleHint offsets still clear the shorter HUD. Pinned by Task 3 offset check + manual check.

---

### Task 1: Compact top strip, collapsible map, and island menu

**Files:**
- Create: `src/world/IslandMenu.tsx`
- Modify: `src/world/IslandUI.tsx` (top-left strip, top-right aside, Escape/P guards, UnlockToast offset)
- Include: `docs/superpowers/specs/2026-12-26-hud-cleanup-design.md`
- Include: `docs/superpowers/plans/2026-12-26-hud-cleanup.md`

**Interfaces:**
- Consumes: existing `warmthFor`/`starCount`, `useGameStore`, `useIslandStore`, `FaceIcon`.
- Produces in `src/world/IslandMenu.tsx`:
  - `export function IslandMenu(props: { onClose: () => void; onOpenJournal: () => void; onOpenWardrobe: () => void; onOpenQuality: () => void }): JSX.Element`
  - Behavior: overlay click + Escape handled by IslandUI; overlay itself calls `onClose`; close button auto-focused on mount (`aria-label="Close island menu"`), heading `id="island-menu-title"` text "Island menu", eyebrow "A little corner of the island".
  - Items (full-width `key` rows, `text-left`):
    1. "Star Book" — calls `useIslandStore.getState().openStarBook(); onClose()`
    2. "Journal" — calls `onOpenJournal()`
    3. "Wardrobe" — calls `onOpenWardrobe()`
    4. "Graphics quality" with right-side muted current mode text (`qualityMode === 'auto' ? 'Auto · ' + qualityLevel : qualityMode`) — calls `onOpenQuality()`
    5. "Pause" / "Resume" (based on `useGameStore`/island `paused`) — calls `useIslandStore.getState().togglePaused(); onClose()`
    6. Anchor `<a href="#sheet" className="key ...">Character sheet</a>` with `onClick={onClose}`
  - Quiet footer line: when `warmthFor(useGameStore.getState().stars).doorUnlocked` (subscribe to `stars`) render "Cottage door is open."; otherwise nothing.
  - `IslandMenu` does not handle keyboard events itself.

**Steps:**

- [ ] **Step 1: Create `src/world/IslandMenu.tsx`**

Implement the dialog component described in Interfaces, using the overlay/inner-panel classes from `CarePanel.tsx` (`pointer-events-auto fixed inset-0 z-30 ...`, `panel max-h-[calc(100dvh-24px)] w-full max-w-[360px] ...`) with `onClick={onClose}` on the overlay and `stopPropagation` on the panel. Use existing `StarIcon` from `../components/icons` if imported already in IslandUI (check `src/world/IslandUI.tsx` icon imports; otherwise inline a simple SVG or reuse `FaceIcon` where appropriate — no new asset files).

- [ ] **Step 2: Update `src/world/IslandUI.tsx` top-left strip**

- Remove the `<a href="#sheet">Character sheet</a>` link from the wordmark panel; keep `FaceIcon` + `<h1>Mochi’s Little World</h1>`.
- In the row under the title, keep ONLY: berries chip, flowers chip, Softness chip, and the existing `Mochiko’s day` chip (keep its full-state classes/labels). Remove Kiss, Carry, Stars, Journal, Wardrobe, Quality, Pause buttons and the "Cottage door open" chip from this row.

- [ ] **Step 3: Update `src/world/IslandUI.tsx` top-right map + menu**

- Add `const [menuOpen, setMenuOpen] = useState(false)` beside `mapOpen`.
- Make the map toggle always rendered (remove `lg:hidden` from its button) and render the map panel only when `mapOpen` (replace `max-lg:hidden` gating); opening the map sets `careActionsOpen` false once Task 2 adds it (until then no-op).
- Put the map button and a new menu button (`☰`, `aria-label={menuOpen ? 'Close island menu' : 'Open island menu'}`, `aria-expanded={menuOpen}`, `aria-controls="island-menu"`) side by side in a `flex items-center gap-2` row inside the `aside`; opening the menu closes the map.
- Render `{menuOpen && <IslandMenu onClose={() => setMenuOpen(false)} onOpenJournal={() => { setMenuOpen(false); setJournalOpen(true) }} onOpenWardrobe={() => { setMenuOpen(false); setWardrobeOpen(true) }} onOpenQuality={() => { setMenuOpen(false); setQualityOpen(true) }} />}` with the other panels at the bottom.
- Add `!menuOpen` to the `KeyP` guard.
- Extend the Escape chain before `paused`: `else if (menuOpen) setMenuOpen(false)` then `else if (mapOpen) setMapOpen(false)`; add `menuOpen`, `mapOpen` to the effect dependency array.
- Adjust `UnlockToast` top offset in `src/world/IslandUI.tsx` from `top-[154px] ... lg:top-24` to clear the now-shorter strip, e.g. `top-[124px] sm:top-[136px]` (verify visually or keep prior values if no overlap).

- [ ] **Step 4: Verify**

Run: `pnpm exec tsc -b && pnpm exec vitest run && pnpm build`
Expected: all tests pass; no TypeScript/build errors.

Manual check: top-left shows wordmark + berries/flowers/Soft/day; top-right map starts closed on desktop and mobile and toggles; `☰` opens menu and each item reaches its dialog; "Cottage door is open" appears in menu when unlocked; Escape closes menu, then map; P does not pause while menu is open.

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/specs/2026-12-26-hud-cleanup-design.md docs/superpowers/plans/2026-12-26-hud-cleanup.md src/world/IslandMenu.tsx src/world/IslandUI.tsx
git commit -m "feat(hud): compact top strip, collapsible map, and island menu"
```

---

### Task 2: Mochiko action cluster in the bottom-right stack

**Files:**
- Create: `src/world/MochikoActions.tsx`
- Modify: `src/world/IslandUI.tsx` (add cluster state, place component in bottom-right stack, remove old top-row handlers/imports that become unused, Escape/P guard for cluster)

**Interfaces:**
- Consumes: `useGameStore` fields `inventory`, `flowers`, `carry` + actions `carryHer`; `triggerKiss` from `./kissAction`; `shareBerryWithHer` from `./careAction`; `giveFlowerToHer` from `./giftAction`; `mochiAudio`; `input` from `./useIslandStore`.
- Produces in `src/world/MochikoActions.tsx`:
  - `export function MochikoActions(props: { open: boolean; onOpenChange: (open: boolean) => void; swimming: boolean; touch: boolean }): JSX.Element`
  - Toggle button: text `Mochiko` with chevron (`{open ? '▾' : '▸'}`), `aria-expanded={open}`, `aria-controls="mochiko-actions"`, `className="key flex items-center gap-1.5 px-4 py-2.5 font-display text-[15px] font-semibold"`; click calls `onOpenChange(!open)`.
  - When `open`, render above the toggle a `panel` block (`id="mochiko-actions"`, `role="group"`, `aria-label="Things to do with Mochiko"`) with a vertical stack of buttons in this order, each calling its action then `onOpenChange(false)`:
    1. Kiss — `triggerKiss()`; pink style `bg-[#FFE4F0] hover:bg-[#FFCBE0] text-[#A84370]`, `💋 Kiss`.
    2. Carry / Put down — `const next = !useGameStore.getState().carry; useGameStore.getState().carryHer(next); mochiAudio.play(next ? 'pickup' : 'thump')`; label `🤲 Put down` when carrying else `🫶 Carry`; `aria-pressed={carry}`.
    3. Share berry — only when `inventory > 0`; `shareBerryWithHer()`; pink rim style `[--edge:#C76B8E] [--face:#FFE4F0] [--rim:#E79AB8]`, `BerryIcon` from `../components/icons`, label `Share berry`.
    4. Give flower — only when `flowers > 0 && !swimming`; `giveFlowerToHer()`; same pink style, `FlowerIcon`, label `Give flower`, plus keycap `G` when `!touch`.
    5. Feed Mochi — only when `inventory > 0`; sets `input.feed = true`; `coral-btn`, `BerryIcon`, label `Feed Mochi`, plus keycap `E` when `!touch`.
  - Each button keeps its existing `aria-label` from the old HUD buttons (Kiss: "Kiss Mochiko to restore softness"; Carry: "Carry Mochiko with you"/"Put Mochiko down"; Share berry: "Share a berry with Mochiko"; Give flower: touch-aware "Give a flower to Mochiko"/"Give a flower to Mochiko (G)"; Feed Mochi: existing visible label).

**Steps:**

- [ ] **Step 1: Create `src/world/MochikoActions.tsx`** as specified in Interfaces.

- [ ] **Step 2: Wire into `src/world/IslandUI.tsx`**

- Add `const [careActionsOpen, setCareActionsOpen] = useState(false)`.
- In the bottom-right stack (`flex flex-col items-end gap-3`), render `<MochikoActions open={careActionsOpen} onOpenChange={(open) => { setCareActionsOpen(open); if (open) setMapOpen(false) }} swimming={swimming} touch={touch} />` after the Return/Spot buttons and before the Hop/touch controls and "See the whole island" button. Remove the old `Give flower`, `Share berry`, and `Feed Mochi` buttons from that stack (their handlers now live in `MochikoActions`).
- Update the `KeyP` guard to include `!careActionsOpen`.
- Extend the Escape chain: after `mapOpen` add `else if (careActionsOpen) setCareActionsOpen(false)`; add `careActionsOpen` to the effect dependencies.
- Remove imports in `IslandUI.tsx` that became unused (`giveFlowerToHer`, `shareBerryWithHer` unless still used elsewhere in the file — check with `tsc` and remove).

- [ ] **Step 3: Verify**

Run: `pnpm exec tsc -b && pnpm exec vitest run && pnpm build`
Expected: all tests pass; no TypeScript/build errors.

Manual check: bottom-right shows `Mochiko ▸`; expanding shows only applicable actions; each performs with the same sound/feedback as before and collapses; Share berry completes a dealt berry moment; cluster stays on-screen on a narrow viewport; Escape closes cluster before map/pause; P does nothing while cluster open.

- [ ] **Step 4: Commit**

```bash
git add src/world/MochikoActions.tsx src/world/IslandUI.tsx
git commit -m "feat(hud): move Mochiko actions into a compact expandable cluster"
```

---

### Task 3: Care panel row action buttons and final verification

**Files:**
- Modify: `src/world/CarePanel.tsx`
- Modify: `src/world/IslandUI.tsx` (only if offset/cleanup tweaks are needed)

**Interfaces:**
- Consumes: `triggerKiss` from `./kissAction`, `shareBerryWithHer` from `./careAction`, `giveFlowerToHer` from `./giftAction`, `mochiAudio` from `../audio/mochi`, `useGameStore` fields `inventory`, `flowers`, `carry` + `carryHer`.
- Produces: `CarePanel` rows for `kiss`, `carry`, `berry`, `flower` gain a direct action button when the moment is pending.

**Steps:**

- [ ] **Step 1: Add row actions in `src/world/CarePanel.tsx`**

- Select `inventory`, `flowers`, `carry` from `useGameStore`.
- Define `runAction = (id: CareMomentId) => { switch (id) { ... } onClose() }`:
  - `kiss`: `triggerKiss()`
  - `carry`: `const next = !useGameStore.getState().carry; useGameStore.getState().carryHer(next); mochiAudio.play(next ? 'pickup' : 'thump')`
  - `berry`: `shareBerryWithHer()`
  - `flower`: `giveFlowerToHer()`
  - `stroll` / `cozy`: no button.
- In each row: when `done`, keep the existing done ✓ label. When pending:
  - `stroll`/`cozy`: keep the hint pill (e.g. "Walk together", "Rest near her").
  - `kiss`: button label "Kiss", `key` small style (`px-3 py-1.5 font-display text-[13px] font-semibold`), pink Kiss styling from the old top bar.
  - `carry`: button label `carry ? 'Put down' : 'Carry'`, `aria-pressed={carry}`.
  - `berry`: if `inventory > 0`, button "Share berry"; else disabled button with visible text "Need a berry" and `aria-label="Share a berry — find a berry first"`; `disabled` styling `opacity-60`.
  - `flower`: if `flowers > 0`, button "Give flower"; else disabled button with visible text "Need a flower" and `aria-label="Give a flower — pick a flower first"`; `disabled` styling `opacity-60`.
  - Button `onClick={() => runAction(id)}` (with the action button's click not closing overlay before action runs; `onClose` called at end of `runAction`).

- [ ] **Step 2: Offset polish in `src/world/IslandUI.tsx`**

If manual inspection shows overlap, adjust `IdleHint` bottom offset (currently `bottom-[170px] sm:bottom-[116px]`) and/or `UnlockToast` top offset so they clear the shorter strip and the expanded cluster toggle. Do not change unrelated layout.

- [ ] **Step 3: Final verification**

Run:
```bash
pnpm exec tsc -b
pnpm exec vitest run
pnpm build
```
Expected: all tests pass (247+); no TypeScript/build errors.

Manual check (desktop + narrow viewport):
- Walking top strip: wordmark + berries, flowers, Soft, Mochiko's day only.
- Map starts closed everywhere, toggles open/closed; `☰` opens menu; Star Book, Journal, Wardrobe, Graphics quality, Pause/Resume, Character sheet all work; "Cottage door is open" shows in menu when unlocked; P is ignored while menu/care panel/cluster is open; Escape closes one layer at a time.
- `Mochiko ▸` cluster shows only applicable actions and performs each with existing feedback; Share berry completes a dealt berry moment; Give flower hidden while swimming; Feed Mochi sets input.feed like before.
- Care panel rows: Kiss/Carry/Share berry/Give flower perform and close the panel; zero-resource buttons are disabled with visible "Need a berry"/"Need a flower"; done rows show done; timed rows show hints only.
- Care chip/bubble/day rollover/save-reload unchanged; no overlaps on narrow phone.

- [ ] **Step 4: Commit**

```bash
git add src/world/CarePanel.tsx src/world/IslandUI.tsx
git commit -m "feat(hud): add direct care actions to Mochiko's day panel"
```

---

## Final check

Run `pnpm exec tsc -b && pnpm exec vitest run && pnpm build`; confirm clean `git status` and all commits on `arena/bf587e08-mochi-lil-world`.
