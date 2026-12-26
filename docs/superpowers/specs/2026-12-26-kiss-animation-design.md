# Kiss animation — design

## Intent

Make the existing kiss action feel like a real relationship beat between Mochi and Mochiko instead of an instant stat bump. A kiss should read clearly at a glance, work wherever the player triggers it, and make reviving Mochiko from Dormant feel special.

## Goals

- A ~1.4 s two-character smooch when Mochi and Mochiko are close, a nuzzle when Mochiko is carried, and a blown-kiss heart that crosses the island when she is far away.
- Both characters react: eyes close, cheeks blush, ear perk, squash/stretch, lean/hop, and a happy settle.
- Reuse the existing GLB, morph targets, clay materials, hearts, and audio. No new art or audio assets.
- Keep the existing kiss rules untouched: +35 Softness, 20 s cooldown, `smooches`, `revived`, `met`, journal discovery, and persistence.
- Stay lightweight and non-React-driven per frame, with `prefers-reduced-motion` support.

## Non-goals

- No camera cutscene, camera lock, UI takeover, or letterboxing.
- No new store/save fields or changed cooldown/economy balance.
- No new character rig or extra GLB animations.
- No proximity requirement for kissing; the UI button and K continue to work from anywhere. Distance only chooses the animation mode.

## Approaches considered

- **A — Quick peck:** a half-second lean and heart burst. Cheap, but barely registers.
- **B — Full smooch (chosen):** a staged beat with near, carried, and far variants, including a flying heart for far kisses.
- **C — Kiss mini-cutscene:** camera swing and slowed time. Cinematic, but it interrupts control, fights the mobile camera, and risks motion sickness.

## Design

### Shared cue and pure timeline

- Add `src/game/kiss.ts` with pure functions: classify the kiss as `near`, `carry`, or `far` from carry state and distance; sample a timeline (`elapsedMs`, `calm`) into values for both characters and the director (turn, anticipation, lean, hop, tiptoe, twirl, eyes-closed, happy, blush, heart/ring intensity, event beats).
- Add `src/world/kissLive.ts` holding the single active cue `{ startedAt, mode, revived, from, to }`. Both characters and the director read this in `useFrame`, so no per-frame React renders occur.
- Add a `triggerKiss()` helper used by both call sites (K in `Explorer`, the Kiss button in `IslandUI`): call the store, ignore if cooled, choose the mode, start the cue, and return the result. Audio and particle bursts move out of the call sites and fire from the timeline beats.

### Modes

- **Near (within ~1.85 m, not carried):** Mochi stops walking for the beat, turns to Mochiko, and Mochiko glides to a spot just in front of him and faces him. Sequence: anticipation squash and ear perk → lean in / rise on tiptoe → eyes close, cheeks blush, contact squash, heart burst + `mwah`/`revive` (contact at ~0.55 s) → bounce apart, Mochiko's happy twirl, extra hearts → settle. Movement unlocks and normal follow resumes at the end.
- **Carry:** no extra movement. Mochiko nuzzles up from his arms; Mochi tilts his head toward her. Same eye-close, blush, contact burst, and happy settle.
- **Far (beyond ~1.85 m, not carried):** Mochi turns toward Mochiko and blows a kiss (lean + hop). A small heart mesh leaves him and travels on a visible parabolic arc (~0.85 s) to her, trailing sparkles. On arrival she hops, blushes, catches it with a small twirl and heart burst; if revived, the arrival burst and revival ring are pink/gold. Mochi settles as the heart lands.
- **Dormant revival:** the revival ring is driven by `cue.revived`, not current `state`, so it reliably shows even though the store immediately raises Softness above Dormant. Ring expands and fades at the contact/catch moment.

### Character integration

- `HamsterModel` accepts an optional `kissRole` (`'mochi' | 'mochiko'`). While a cue is active, its frame loop blends role-appropriate expression overrides (`Blink` for closed eyes, `Happy`, per-role blush, ear perk) on top of the existing expression weights. The character sheet does not pass it, so it is unchanged.
- `Explorer` applies Mochi's facing, lean, anticipation/hop, and contact squash on its existing `body`/`lean` groups after normal locomotion transforms, and pauses horizontal movement while the cue runs (camera stays free). Input keys are not cleared, so a held key resumes naturally afterward.
- `Her` applies Mochiko's kiss-spot glide, facing, tiptoe/lean, catch hop, twirl, and settle on her existing group, then hands control back to follow/carry/rest logic. Carry mode adds only a nuzzle offset.
- A small `KissDirector` component mounted once with the island owns cue timing: it fires beat sounds (`mwah`/`revive`, `chirp` for the catch), emits heart/sparkle bursts, renders the traveling heart for far mode, and clears the cue at the end.

### UI, audio, and motion preferences

- The Kiss button and K retain their current labels and cooldown behavior; the animation is the feedback. Cooled presses do nothing, as today.
- Sound and hearts happen at the contact or catch beat, not at button press.
- With `prefers-reduced-motion`, the cue shortens to ~0.6 s: no slide, hop, twirl, or arcing projectile; both characters still close their eyes/blush and a small heart/ring appears, keeping the narrative beat without large movement.

## Verification

- Unit tests for `src/game/kiss.ts`: mode classification (carry / near / far), timeline endpoints, contact/blush/revive beats, calm variant, and beat event timing.
- `pnpm exec tsc -b`, `pnpm exec vitest run`, `pnpm build`, plus an in-browser check of near, carried, far, dormant-revival, and reduced-motion kisses.

## Builder notes

- Keep all numeric timings/thresholds in `src/game/kiss.ts` so tuning does not touch components.
- Do not add per-frame Zustand updates or new geometry per frame; reuse the existing heart geometry helper (`heartShape`/`puffy` in `src/world/kit.ts`) for the traveling heart.
- No changes to save format, store balance, or the existing Mochiko follow/journal behavior beyond the temporary kiss overrides.
