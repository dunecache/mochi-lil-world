# Calm HUD Cleanup — Short Design

**Date:** 2026-12-26
**Status:** Proposed (awaiting approval)
**Scope:** UI cleanup in `src/world/IslandUI.tsx` (plus small new panel component if useful). No gameplay, save, store, or asset changes.

## Intent and why

The walking HUD has accumulated controls from every feature. On a phone the top-left strip wraps to two or more rows of up to 11 pills, the map card sits permanently on desktop, and the bottom-right stack can show six or seven large buttons at once. For a cozy caretaking game the interface should stay quiet and let the island scene lead, while keeping caretaking one tap away.

## Goals

- While walking, the top area shows only a small wordmark plus four glanceable status items: berries, flowers, Soft, and Mochiko's day.
- Secondary tools and settings live behind one menu button (`☰`) beside the map.
- The map is collapsed by default on every screen size and opens on demand.
- Care actions remain reachable in one or two taps on touch, and keyboard shortcuts (F, E, G, P, Slash, Space, R, Escape) are unchanged.
- Screen readers keep clear names, expanded/pressed states, and dialog focus behavior.

## Non-goals

- No changes to movement, camera, care rules, Softness, economy, save format, dialogue copy, or dialogs other than the new menu.
- No new art, icons, sounds, or dependencies.
- No redesign of the postcard/zone rail, touch joystick, swim controls, Star Book, journal, wardrobe, or care panel visuals beyond the care-row action buttons and the panel trigger.

## Anti-goals

- Hiding status so far that players forget their berries or Mochiko's progress.
- Making caretaking require opening a full dialog every time on touch.
- Adding nested menus or a second HUD mode that behaves differently by device beyond existing touch labels.

## Constraints

- Existing chips/buttons reuse the `panel`, `key`, `coral-btn` classes and current icons (`BerryIcon`, `FlowerIcon`, `StarIcon`, `OutfitIcon`, `CareIcon`).
- Preserve existing `z` layering and `pointer-events-none` container with `pointer-events-auto` on interactive children.
- Keyboard and touch parity: every button that was reachable before stays reachable, possibly one tap deeper.
- Reduced motion and all dialogs keep working as today.

## Approaches considered

- **A — Calm corner HUD (chosen):** compact status strip; map + `☰` menu top-right; care actions moved into an expandable bottom-right cluster and into care-panel rows.
- **B — Minimal play view:** only the day chip and `☰` while walking. Calmer but hides berries/flowers/Soft and adds taps.
- **C — Grouped tabs:** top row replaced by Mochi / Mochiko / Island tabs. Smallest code change, but still two rows of chrome on phones.

A was picked: it cuts the top strip to ~4 status items, removes the permanent map card, and keeps caretaking close at hand for touch.

## Design

### Top-left strip

- Wordmark panel keeps `FaceIcon` + "Mochi's Little World"; the "Character sheet" link moves into the `☰` menu.
- Directly below: one row (wrapping only if needed) of four compact items: berries, flowers, Soft, and the Mochiko's day button (existing chip, existing full-day state, opens `CarePanel`).
- Kiss, Carry, Stars, Journal, Wardrobe, Quality, and Pause are removed from this row.

### Top-right: map + menu

- Map toggle button is always rendered (not `lg:hidden`). The map panel is closed by default at every breakpoint and appears beneath the toggle when tapped; tapping the toggle again or pressing Escape closes it.
- A `☰` button sits beside the map toggle, with `aria-expanded` and label "Open island menu" / "Close island menu".
- The menu opens as a small dialog panel (same overlay/dialog styling as other panels, auto-focused close button, closes on overlay click, Escape, or choosing an item). Items:
  - Star Book (opens the existing Star Book and closes the menu)
  - Journal
  - Wardrobe
  - Graphics quality (shows current mode/level)
  - Pause / Resume
  - Character sheet link (`#sheet`, existing anchor)
  - A quiet line "Cottage door is open" when the door is unlocked (replaces the old top-strip chip).
- Menu open state is included in the P-key guard and the Escape chain (Escape closes menu before unpausing or leaving walk mode).

### Care actions

- A compact **Mochiko ▸** toggle sits in the bottom-right action stack (above "See the whole island", below contextual spot/return actions). Tapping it expands an inline cluster of only the applicable actions:
  - Kiss (always)
  - Carry / Put down (always)
  - Share berry (when `inventory > 0`)
  - Give flower (when `flowers > 0`, hidden while swimming, matching today)
  - Feed Mochi (when `inventory > 0`)
- Choosing an action runs the exact existing handler/feedback and collapses the cluster. Opening the cluster closes the map panel; `aria-expanded` reflects state; Escape closes it first in the chain.
- `CarePanel` rows for the action moments gain a direct action button: Kiss, Carry/Put down, Share berry, Give flower. Berry/flower buttons are disabled at zero resources (with accessible explanation), and pressing an action closes the panel so Mochiko's reaction is visible. Timed rows (stroll/cozy) keep their hint text only.
- `Share berry` keeps calling `shareBerryWithHer()` (touch parity for the berry moment), so no care behavior changes.

### Unchanged

- Bottom-left joystick/tips/swim hints/depth, `SpotAction`, `Return to Island`, `Hop`, `See the whole island`, `IdleHint`, `Arrival`, `UnlockToast` (repositioned only if the shorter top strip makes its offset wrong), pause overlay, and every existing dialog.
- All keyboard shortcuts and their handlers.

## Verification

- `pnpm exec tsc -b`, `pnpm exec vitest run`, `pnpm build`.
- Manual local check (desktop and narrow/touch viewport):
  - Walking top strip shows wordmark + 4 status items; map starts closed on desktop and mobile; `☰` opens menu; every moved tool still opens its dialog; P ignores menu; Escape unwinds menu/map/care/panels first.
  - Mochiko cluster expands with applicable actions; Kiss/Carry/Share berry/Give flower/Feed Mochi behave and sound as before; Share berry still completes a berry care moment.
  - Care panel row buttons perform the action and close the panel; disabled states at zero resources are clear and keyboard/screen-reader accessible.
  - Care chip, bubble, day rollover, and save/reload behavior are unchanged.

## Open items for the builder

- Exact menu layout/spacing and mobile sizing within the existing `panel`/dialog patterns.
- Whether the cluster expands upward or inline as a row on narrow screens, provided it stays within the viewport and doesn't overlap the joystick.
- Any `IdleHint`/`UnlockToast` offset tweaks needed after the top strip shrinks.
