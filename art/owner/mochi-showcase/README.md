# Mochi showcase

Interactive 3D turnaround of Mochi the hamster: React Three Fiber app plus the Blender script that builds the model.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check, then bundle into dist/
npm run preview    # serve dist/ on http://localhost:4173
```

The generated models are already in `public/models`, so Blender is only needed to change the character.

## Rebuilding the character

```bash
npm run asset      # needs `blender` on PATH; built with Blender 5.2 LTS
```

Extra flags go after `--`:

```bash
blender --background --python scripts/blender_hamster_generator.py -- --save-blend --no-draco --out some/dir
```

It writes `hamster_character.glb` (all quads before export, 7 morph targets, 6 clips, Draco) and `hamster_accessories.glb`.

## Where things live

| Path | Purpose |
| --- | --- |
| `scripts/blender_hamster_generator.py` | Mesh, materials, shape keys, clips, GLB export |
| `scripts/crop_reference.py <sheet folder>` | Cuts the overlay images out of the reference sheet |
| `src/components/HamsterScene.tsx` | Canvas, lights, camera rig, bloom |
| `src/components/Stage.tsx` | Cream floor, shadows, meadow |
| `src/components/HamsterModel.tsx` | GLB loading, morphs, breathing, ear twitch, bounce, accessories |
| `src/components/ExpressionParticles.tsx` | Z's, sparkles, `!` and `+` marks |
| `src/components/ReferenceOverlay.tsx` | Sheet overlay, positioned from `src/data/reference.ts` |
| `src/components/UIOverlay.tsx` | Swatches, expressions, turnaround dial, view modes |
| `src/store/useDemoStore.ts` | All shared state |
| `src/data/palette.ts` | The palette and which materials each swatch owns |

## Colour

There is no tone mapping. The light rig follows the camera, and is balanced so fur facing the key light lands on its palette hex; shaded areas are darker by design. Press **Flat hex** to see every part in its exact colour with no lighting.
