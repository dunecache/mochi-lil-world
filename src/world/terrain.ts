import * as THREE from "three";
import { palette } from "./palette";

export const WATER_LEVEL = -0.18;

export const BEACH = { x: 9.4, z: -7.2 };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const gauss = (x: number, z: number, cx: number, cz: number, sigma: number) =>
  Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * sigma * sigma));

function blendPad(
  h: number,
  target: number,
  x: number,
  z: number,
  cx: number,
  cz: number,
  inner: number,
  outer: number,
) {
  const d = Math.hypot(x - cx, z - cz);
  return lerp(h, target, 1 - smoothstep(inner, outer, d));
}

function hash2(ix: number, iz: number) {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function valueNoise(x: number, z: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a * (1 - ux) * (1 - uz) + b * ux * (1 - uz) + c * (1 - ux) * uz + d * ux * uz;
}

/** Gently irregular coastline around the origin; ~12.1 to ~13.9 units. */
export function islandRadiusAt(theta: number) {
  return 13 + 0.55 * Math.sin(3 * theta + 0.4) + 0.35 * Math.cos(5 * theta + 1.2);
}

/**
 * Shared terrain height field: central hill, cottage knoll, a sunken pond basin,
 * flat pads for the main landmarks and a beach rim that slides under the water.
 */
export function terrainHeight(x: number, z: number) {
  const r = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  const edge = islandRadiusAt(theta);

  let h =
    0.26 +
    0.34 * gauss(x, z, 0, 0.4, 4.8) +
    0.18 * gauss(x, z, -6.5, 1.5, 2.6) +
    0.14 * gauss(x, z, -7.5, -6, 2.8) +
    0.72 * gauss(x, z, 0, -7, 4.0);

  // Sunken pond basin: the island-wide water plane fills it naturally.
  h = blendPad(h, -0.55, x, z, 1, 7, 1.0, 2.6);

  // Coastline descent into the sea.
  const shore = smoothstep(edge - 3.4, edge - 0.2, r);
  h = lerp(h, -0.55, shore * shore);
  if (r > edge) h = lerp(h, -0.9, smoothstep(edge, edge + 1.5, r));

  // Flat-ish yards on the high ground (kept flat after the coast falloff).
  h = blendPad(h, 0.42, x, z, 0, 0, 2.1, 3.6);
  h = blendPad(h, 1.12, x, z, 0, -7, 2.8, 4.3);
  h = blendPad(h, 0.34, x, z, 7, 1, 2.3, 3.6);
  h = blendPad(h, 0.28, x, z, -7, 2, 1.8, 3.0);
  h = blendPad(h, 0.26, x, z, -8, -7, 2.0, 3.2);

  // The beach pad lifts a sandy shelf back above the water on the east side.
  h = blendPad(h, 0.05, x, z, BEACH.x, BEACH.z, 1.9, 3.6);

  return h;
}

const GRASS = new THREE.Color(palette.grass);
const GRASS_LIGHT = new THREE.Color(palette.foliageLight);
const GRASS_DARK = new THREE.Color(palette.foliageDark);
const SAND = new THREE.Color(palette.path);

/** Vertex colour for the terrain: mottled pastel grass that warms into sand at the shore. */
export function terrainColor(x: number, z: number, h: number, target = new THREE.Color()) {
  const r = Math.hypot(x, z);
  const edge = islandRadiusAt(Math.atan2(z, x));
  const n1 = valueNoise(x * 0.55 + 3.1, z * 0.55 + 7.7);
  const n2 = valueNoise(x * 1.4, z * 1.4);

  target.copy(GRASS);
  target.lerp(GRASS_LIGHT, smoothstep(0.5, 0.85, n1) * 0.85);
  const dark = clamp01((1 - smoothstep(0.25, 0.45, n1)) * 0.55 + (n2 > 0.72 ? 0.12 : 0));
  target.lerp(GRASS_DARK, dark * 0.75);

  const beachDist = Math.hypot(x - BEACH.x, z - BEACH.z);
  const sand = Math.max(
    1 - smoothstep(0.08, 0.24, h),
    smoothstep(edge - 2.4, edge - 1.4, r) * 0.9,
    1 - smoothstep(2.0, 2.9, beachDist),
  );
  target.lerp(SAND, clamp01(sand));
  return target;
}
