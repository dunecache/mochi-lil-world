import { useMemo } from "react";
import * as THREE from "three";
import { createClay } from "../scene/clay";
import { palette } from "./palette";
import { islandRadiusAt, terrainColor, terrainHeight } from "./terrain";

const RINGS = 40;
const SEGMENTS = 120;
const EXTRA_RADIUS = 1.6;

const PATH_SAMPLES = 44;
const PATH_WIDTH = 0.3;
const PATH_Y = 0.03;

/** Winding paths from the welcome garden out to each landmark (x, z control points). */
const PATHS: [number, number][][] = [
  [
    [0, 0],
    [0.7, -2.2],
    [-0.6, -4.2],
    [0, -5.4],
  ],
  [
    [0, 0],
    [2.2, 0.6],
    [4.3, 0.4],
    [5.4, 0.8],
  ],
  [
    [0, 0],
    [0.5, 1.8],
    [-0.3, 3.6],
    [0.6, 4.9],
  ],
  [
    [0, 0],
    [-2.1, 0.5],
    [-3.9, 1.2],
    [-5.3, 1.8],
  ],
  [
    [0, 0],
    [2.4, -1.8],
    [4.9, -3.5],
    [7.2, -5.3],
  ],
];

function buildTerrainGeometry() {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const color = new THREE.Color();

  // Centre vertex.
  positions.push(0, terrainHeight(0, 0), 0);
  terrainColor(0, 0, terrainHeight(0, 0), color);
  colors.push(color.r, color.g, color.b);

  for (let i = 1; i <= RINGS; i++) {
    const f = i / RINGS;
    for (let j = 0; j < SEGMENTS; j++) {
      const theta = (j / SEGMENTS) * Math.PI * 2;
      const r = (islandRadiusAt(theta) + EXTRA_RADIUS) * Math.pow(f, 0.92);
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const h = terrainHeight(x, z);
      positions.push(x, h, z);
      terrainColor(x, z, h, color);
      colors.push(color.r, color.g, color.b);
    }
  }

  const ringStart = (ring: number) => 1 + (ring - 1) * SEGMENTS;

  for (let j = 0; j < SEGMENTS; j++) {
    const next = (j + 1) % SEGMENTS;
    indices.push(0, ringStart(1) + next, ringStart(1) + j);
  }
  for (let i = 1; i < RINGS; i++) {
    const inner = ringStart(i);
    const outer = ringStart(i + 1);
    for (let j = 0; j < SEGMENTS; j++) {
      const next = (j + 1) % SEGMENTS;
      const a = inner + j;
      const b = inner + next;
      const c = outer + j;
      const d = outer + next;
      indices.push(a, d, c, a, b, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function buildPathGeometry() {
  const positions: number[] = [];
  const indices: number[] = [];

  for (const controls of PATHS) {
    const curve = new THREE.CatmullRomCurve3(
      controls.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      "catmullrom",
      0.5,
    );
    const points = curve.getPoints(PATH_SAMPLES);
    const base = positions.length / 3;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;
      const endFade = Math.min(1, i / 3, (points.length - 1 - i) / 3);
      const w = PATH_WIDTH * (0.55 + 0.45 * endFade);
      const lx = p.x + nx * w;
      const lz = p.z + nz * w;
      const rx = p.x - nx * w;
      const rz = p.z - nz * w;
      positions.push(lx, terrainHeight(lx, lz) + PATH_Y, lz);
      positions.push(rx, terrainHeight(rx, rz) + PATH_Y, rz);
    }

    for (let i = 0; i < points.length - 1; i++) {
      const l = base + i * 2;
      const r = l + 1;
      const lNext = l + 2;
      const rNext = l + 3;
      indices.push(l, lNext, r, r, lNext, rNext);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function Terrain() {
  const terrainGeometry = useMemo(() => buildTerrainGeometry(), []);
  const pathGeometry = useMemo(() => buildPathGeometry(), []);
  const terrainMaterial = useMemo(
    () => createClay({ vertexColors: true, roughness: 0.95, wrap: 0.35, gloss: 0.02 }),
    [],
  );
  const pathMaterial = useMemo(
    () =>
      createClay({
        hex: palette.path,
        roughness: 0.95,
        wrap: 0.35,
        gloss: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    [],
  );

  return (
    <>
      <mesh geometry={terrainGeometry} material={terrainMaterial} receiveShadow />
      <mesh geometry={pathGeometry} material={pathMaterial} receiveShadow />
    </>
  );
}
