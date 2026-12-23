// tools/import-owner-mochi.mjs — installs the owner-supplied Mochi GLB.
// Source of truth: art/owner/mochi.glb (Blender export, 28 named parts).
// Pipeline step: normalises scale/height to the project's 1.05 units, grounds
// at y=0, and applies the small parity fixes agreed for the character sheet:
//  - hide the open mouth cavity/tongue and the two extra sparkle glints
//    (the sheet shows a closed "w" smile with buck teeth and one glint per eye)
//  - move each eye's glint to the upper-right of the eye (sheet parity)
//  - nudge the tail slightly into the body so it reads as an attached bump
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const SRC = "art/owner/mochi.glb";
const OUT = "public/models/mochi.glb";
const TARGET_HEIGHT = 1.05;

const buf = readFileSync(SRC);
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
let off = 20 + jsonLen;
const binLen = buf.readUInt32LE(off);
const bin = Buffer.from(buf.subarray(off + 8, off + 8 + binLen));

// --- Palette (spec 3.5), converted sRGB hex -> linear glTF factors ---
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hexLinear = (hex) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => srgbToLinear(v / 255));
};
const FUR = hexLinear("#F2B878");
const CREAM = hexLinear("#FFF0D9");
const EAR_IN = hexLinear("#F59BA5");
const NOSE = hexLinear("#F58C9C");
const PAWS = hexLinear("#F3A5A8");
const EYE = hexLinear("#392522");
const MAT_COLORS = { Orange: FUR, EarPink: EAR_IN, Pink: NOSE, Cream: CREAM, Eye: EYE };
for (const mat of json.materials) {
  if (MAT_COLORS[mat.name]) {
    mat.pbrMetallicRoughness = mat.pbrMetallicRoughness ?? {};
    mat.pbrMetallicRoughness.baseColorFactor = [...MAT_COLORS[mat.name], 1];
  }
}
const pinkIdx = json.materials.findIndex((m) => m.name === "Pink");
const pawMat = { ...json.materials[pinkIdx], name: "Paw", pbrMetallicRoughness: { ...json.materials[pinkIdx].pbrMetallicRoughness, baseColorFactor: [...PAWS, 1] } };
const pawIdx = json.materials.length;
json.materials.push(pawMat);
for (const node of json.nodes) {
  if (node.mesh === undefined) continue;
  if (["Foot", "Foot.001", "Paw", "Paw.001"].includes(node.name)) {
    for (const prim of json.meshes[node.mesh].primitives) prim.material = pawIdx;
  }
}

// Recolour the Body vertex-colour palette (fur / cream / blush) to the spec palette.
{
  const prim = json.meshes[0].primitives[0];
  const acc = json.accessors[prim.attributes.COLOR_0];
  const bv = json.bufferViews[acc.bufferView];
  const count = acc.count;
  const base = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) cols[i] = bin.readFloatLE(base + i * 4);
  const oldFur = [0.8468732237815857, 0.38132601976394653, 0.08650045841932297];
  const oldCream = [0.9734452962875366, 0.7912979125976562, 0.5394794940948486];
  const oldBlush = [0.945, 0.595, 0.453];
  // Barycentric weights for the 3 anchors.
  const solve = (col) => {
    const e1 = oldCream.map((v, k) => v - oldFur[k]);
    const e2 = oldBlush.map((v, k) => v - oldFur[k]);
    const r = col.map((v, k) => v - oldFur[k]);
    const a11 = e1[0] * e1[0] + e1[1] * e1[1] + e1[2] * e1[2];
    const a12 = e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2];
    const a22 = e2[0] * e2[0] + e2[1] * e2[1] + e2[2] * e2[2];
    const b1 = r[0] * e1[0] + r[1] * e1[1] + r[2] * e1[2];
    const b2 = r[0] * e2[0] + r[1] * e2[1] + r[2] * e2[2];
    const det = a11 * a22 - a12 * a12;
    let wc = (b1 * a22 - b2 * a12) / det;
    let wb = (b2 * a11 - b1 * a12) / det;
    let wf = 1 - wc - wb;
    const clamp = (v) => Math.max(0, v);
    wc = clamp(wc); wb = clamp(wb); wf = clamp(wf);
    const sum = wf + wc + wb || 1;
    return [wf / sum, wc / sum, wb / sum];
  };
  for (let i = 0; i < count; i++) {
    const col = [cols[i * 3], cols[i * 3 + 1], cols[i * 3 + 2]];
    const [wf, wc, wb] = solve(col);
    for (let k = 0; k < 3; k++) {
      const v = wf * FUR[k] + wc * CREAM[k] + wb * oldBlush[k];
      bin.writeFloatLE(v, base + (i * 3 + k) * 4);
    }
  }
}

const HIDDEN = new Set(["OpenMouth", "Tongue", "Shine.001", "Shine.003"]);
const roots = json.scenes[0].nodes.filter((i) => !HIDDEN.has(json.nodes[i].name));

const rot = (q) => {
  const [x, y, z, w] = q;
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
};

const eyeFor = (glintName) => {
  const eye = json.nodes.find((n) => n.name === (glintName === "Shine" ? "Eye" : "Eye.001"));
  const glint = json.nodes.find((n) => n.name === glintName);
  if (!eye || !glint || !eye.rotation || !glint.rotation) return;
  const R = rot(eye.rotation);
  const d = glint.translation.map((v, k) => v - eye.translation[k]);
  // local offset = R^T * d
  const local = [0, 1, 2].map((i) => R[0][i] * d[0] + R[1][i] * d[1] + R[2][i] * d[2]);
  local[0] = -local[0];
  // world offset = R * local
  glint.translation = [0, 1, 2].map((i) =>
    eye.translation[i] + R[i][0] * local[0] + R[i][1] * local[1] + R[i][2] * local[2],
  );
};
eyeFor("Shine");
eyeFor("Shine.002");

const tail = json.nodes.find((n) => n.name === "Tail");
if (tail) tail.translation[2] += 0.05;

// True vertex bounds already measured from the source: y -0.005 .. 2.7144.
const MIN_Y = -0.005;
const MAX_Y = 2.7144;
const s = TARGET_HEIGHT / (MAX_Y - MIN_Y);
const ty = -MIN_Y * s;

const rootIndex = json.nodes.length;
json.nodes.push({
  name: "Mochi",
  children: roots,
  scale: [s, s, s],
  translation: [0, ty, 0],
});
json.scenes[0].nodes = [rootIndex];

const jsonBuf = Buffer.from(JSON.stringify(json), "utf8");
const padJ = (4 - (jsonBuf.length % 4)) % 4;
const jsonChunk = Buffer.concat([jsonBuf, Buffer.alloc(padJ, 0x20)]);
const binChunk = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4, 0)]);

const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
const jh = Buffer.alloc(8);
jh.writeUInt32LE(jsonChunk.length, 0);
jh.writeUInt32LE(0x4e4f534a, 4);
const bh = Buffer.alloc(8);
bh.writeUInt32LE(binChunk.length, 0);
bh.writeUInt32LE(0x004e4942, 4);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, Buffer.concat([header, jh, jsonChunk, bh, binChunk]));
console.log(`mochi (owner): ${(Buffer.concat([header, jh, jsonChunk, bh, binChunk]).length / 1024).toFixed(0)} KB, scale ${s.toFixed(4)}`);
