import { mulberry32, randRange } from "../game/rng";
import { LANDMARKS } from "../world/layout";
import { islandRadiusAt, terrainHeight } from "../world/terrain";
import { ClayModel, Scatter, type Placement } from "./Sculta";

const ROCK_ONLY = ["rock"] as const;

function ground(x: number, z: number, lift = 0): Placement {
  return { x, y: terrainHeight(x, z) + lift, z };
}

function buildTrees(): Placement[] {
  const rand = mulberry32(0x5eed01);
  const out: Placement[] = [];
  const avoid: { x: number; z: number; r: number }[] = [
    { ...LANDMARKS.spawn, r: 2.6 },
    { ...LANDMARKS.cottage, r: 3.3 },
    { ...LANDMARKS.pond, r: 2.8 },
    { ...LANDMARKS.farm, r: 2.9 },
    { ...LANDMARKS.meadow, r: 2.4 },
    { ...LANDMARKS.grove, r: 2.1 },
    { ...LANDMARKS.beach, r: 4.0 },
  ];

  const COUNT = 28;
  for (let i = 0; i < COUNT; i++) {
    const theta = (i / COUNT) * Math.PI * 2 + randRange(rand, -0.07, 0.07);
    const r = islandRadiusAt(theta) - 0.8 - randRange(rand, 0.2, 1.8);
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    const y = terrainHeight(x, z);
    if (y < 0.06) continue;
    if (avoid.some((a) => Math.hypot(x - a.x, z - a.z) < a.r)) continue;
    // Keep the spawn-to-cottage view corridor open.
    if (Math.abs(x) < 2.3 && z < 2.6 && z > -8.6) continue;
    out.push({
      x,
      y: y - 0.03,
      z,
      rotY: randRange(rand, 0, Math.PI * 2),
      scale: randRange(rand, 1.0, 1.4),
    });
  }

  // Feature trees framing the cottage hill and farm.
  const accents: [number, number, number][] = [
    [-4.3, -8.6, 1.3],
    [4.5, -8.4, 1.25],
    [-7.6, -2.0, 1.15],
    [6.2, -3.4, 1.1],
    [-10.2, -4.6, 1.2],
    [10.2, 0.8, 1.15],
  ];
  for (const [x, z, scale] of accents) {
    out.push({ x, y: terrainHeight(x, z) - 0.03, z, rotY: randRange(rand, 0, Math.PI * 2), scale });
  }
  return out;
}

function scatterAround(
  seed: number,
  cx: number,
  cz: number,
  count: number,
  minR: number,
  maxR: number,
  minScale: number,
  maxScale: number,
  minHeight = 0.04,
): Placement[] {
  const rand = mulberry32(seed);
  const out: Placement[] = [];
  for (let i = 0; i < count; i++) {
    const angle = randRange(rand, 0, Math.PI * 2);
    const r = minR + Math.sqrt(rand()) * (maxR - minR);
    const x = cx + Math.cos(angle) * r;
    const z = cz + Math.sin(angle) * r;
    const y = terrainHeight(x, z);
    if (y < minHeight) continue;
    out.push({
      x,
      y: y - 0.01,
      z,
      rotY: randRange(rand, 0, Math.PI * 2),
      scale: randRange(rand, minScale, maxScale),
    });
  }
  return out;
}

const TREES: Placement[] = buildTrees();

const FLOWERS: Placement[] = [
  ...scatterAround(0xf10, -7, 2, 10, 0.3, 2.1, 0.9, 1.3, 0.02),
  ...scatterAround(0xbead, 1, 7, 3, 2.0, 2.9, 0.85, 1.15, 0.12),
  ...[
    [-2.4, -5.0],
    [2.5, -5.4],
    [-2.7, -8.2],
    [-1.5, 1.5],
    [1.7, 1.7],
  ].map(([x, z]) => ({
    ...ground(x, z),
    rotY: x * 1.7,
    scale: 1.0,
  })),
];

const MUSHROOMS: Placement[] = scatterAround(0x3eed, -8, -7, 7, 0.3, 2.2, 0.58, 0.95, 0.08);

const STRAWBERRIES: Placement[] = scatterAround(0xbe22, 7, 1, 6, 0.35, 1.9, 0.64, 0.82, 0.1);

const ROCKS: Placement[] = [
  [10.8, -5.2, 0.8],
  [8.4, -8.7, 0.55],
  [3.1, 6.2, 0.6],
  [-9.8, 4.2, 0.7],
  [5.0, 4.8, 0.55],
  [-4.8, -5.3, 0.6],
  [5.4, -6.6, 0.5],
  [-10.9, -0.6, 0.85],
].map(([x, z, scale]) => ({ ...ground(x, z, -0.04), rotY: x + z, scale }));

export function Island() {
  const cottageY = terrainHeight(LANDMARKS.cottage.x, LANDMARKS.cottage.z);
  return (
    <>
      <ClayModel
        name="house"
        position={[LANDMARKS.cottage.x, cottageY - 0.02, LANDMARKS.cottage.z]}
        rotation={[0, 0, 0]}
        scale={1.15}
      />
      <Scatter name="tree" placements={TREES} />
      <Scatter name="flower" placements={FLOWERS} castShadow={false} />
      <Scatter name="mushroom" placements={MUSHROOMS} />
      <Scatter name="strawberry" placements={STRAWBERRIES} />
      <Scatter name="props" placements={ROCKS} only={ROCK_ONLY} />
    </>
  );
}
