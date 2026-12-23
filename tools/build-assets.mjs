// tools/build-assets.mjs — rebuilds every GLB and preview from art/*.sculta
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const bin = join("node_modules", "sculta-3d", "bin", "sculta.mjs");
mkdirSync("public/models", { recursive: true });
mkdirSync("art/previews", { recursive: true });
mkdirSync("art/reference", { recursive: true });

for (const file of readdirSync("art").filter((f) => f.endsWith(".sculta"))) {
  const name = file.replace(".sculta", "");
  const glb = `public/models/${name}.glb`;
  const out = execFileSync(process.execPath, [
    bin, "eval", "--strict", "--critique", "--scene",
    "--out", glb, "--render", `art/previews/${name}.png`, join("art", file),
  ], { encoding: "utf8" });
  if (/^(WARN|ERR)/m.test(out)) {
    console.error(out);
    throw new Error(`${file}: fix the WARN/ERR lines above`);
  }
  console.log(`${name}: ${(statSync(glb).size / 1024).toFixed(0)} KB`);
}

// Mochi and the fitted wardrobe accessories come from the owner-supplied
// "Mochi showcase" Blender workspace (art/owner/mochi-showcase) instead of Sculta.
const ownerModels = [
  ["hamster_character.glb", "hamster_character.glb"],
  ["hamster_accessories.glb", "hamster_accessories.glb"],
];
for (const [from, to] of ownerModels) {
  const src = join("art", "owner", "mochi-showcase", "models", from);
  const dst = join("public", "models", to);
  copyFileSync(src, dst);
  console.log(`${to} (owner showcase): ${(statSync(dst).size / 1024).toFixed(0)} KB`);
}
