import { useGLTF } from "@react-three/drei";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { AccessoryId } from "../game/progression";
import { createClay } from "./clay";

const CHARACTER_URL = "/models/mochi.glb";
const ACCESSORIES_URL = "/models/mochi_accessories.glb";
const DRACO_PATH = "/draco/";

/** The Blender generator authors Mochi at 2.365 units tall; the game/world scale is 1.05. */
const SOURCE_HEIGHT = 2.365;
const TARGET_HEIGHT = 1.05;
const BASE_SCALE = TARGET_HEIGHT / SOURCE_HEIGHT;

export type MochiExpression =
  | "neutral"
  | "happy"
  | "blink"
  | "excited"
  | "sleepy"
  | "surprised";

const MORPHS = ["Blink", "Happy", "Excited", "Sleepy", "Surprised"] as const;
type Morph = (typeof MORPHS)[number];

const EXPRESSION_MORPH: Record<Exclude<MochiExpression, "neutral">, Morph> = {
  happy: "Happy",
  blink: "Blink",
  excited: "Excited",
  sleepy: "Sleepy",
  surprised: "Surprised",
};

/** Meshes that close during an idle blink; the mouth keeps whatever it was doing. */
const EYE_MESHES = new Set(["Eyes", "Eyes_Highlight"]);

const MATERIAL_HEX: Record<string, string> = {
  Body_MainFur: "#F2B878",
  Belly_LightFur: "#FFF0D9",
  Tail: "#FFF0D9",
  Ears_Inner: "#F598A5",
  Nose: "#F58C9C",
  Paws_Feet: "#F3A5A8",
  Eyes: "#392522",
  Mouth: "#392522",
  Eyes_Highlight: "#FFFFFF",
  Mouth_Cavity: "#8E2F33",
  Tongue: "#F58C9C",
  Teeth: "#FFFDF8",
};

const ACCESSORY_NODE: Record<AccessoryId, string> = {
  flower_crown: "FlowerCrown",
  glasses: "Glasses",
  wizard_hat: "WizardHat",
};

interface ReactionStep {
  s?: number;
  y?: number;
  config: { tension: number; friction: number };
}

/** One-shot squash / stretch / hop played when an expression is triggered. */
const REACTIONS: Partial<Record<MochiExpression, ReactionStep[]>> = {
  happy: [
    { s: 0.45, y: 0, config: { tension: 420, friction: 22 } },
    { s: -0.4, y: 0.16, config: { tension: 320, friction: 17 } },
    { s: 0.4, y: 0, config: { tension: 420, friction: 24 } },
    { s: 0, y: 0, config: { tension: 220, friction: 11 } },
  ],
  excited: [
    { s: 0.65, y: 0, config: { tension: 520, friction: 24 } },
    { s: -0.65, y: 0.34, config: { tension: 340, friction: 17 } },
    { s: 0.55, y: 0, config: { tension: 480, friction: 26 } },
    { s: -0.55, y: 0.28, config: { tension: 340, friction: 17 } },
    { s: 0.5, y: 0, config: { tension: 480, friction: 26 } },
    { s: 0, y: 0, config: { tension: 220, friction: 10 } },
  ],
  surprised: [
    { s: 0.85, y: 0, config: { tension: 900, friction: 30 } },
    { s: -1, y: 0.12, config: { tension: 700, friction: 20 } },
    { s: 0, y: 0, config: { tension: 260, friction: 9 } },
  ],
  sleepy: [{ s: 0.16, y: 0, config: { tension: 40, friction: 18 } }],
};

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Rig {
  root: THREE.Object3D;
  meshes: THREE.Mesh[];
  earL: THREE.Object3D | null;
  earR: THREE.Object3D | null;
}

/** Swap exporter materials for calibrated clay and collect the handles the frame loop needs. */
function buildCharacter(source: THREE.Object3D): Rig {
  const root = source.clone(true);
  const materials = new Map<string, THREE.MeshPhysicalMaterial>();
  const meshes: THREE.Mesh[] = [];

  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh);
  });

  for (const mesh of meshes) {
    const original = mesh.material as THREE.MeshStandardMaterial;
    const name = original.name;
    const isBlush = name === "Cheek_Blush";
    let material = materials.get(name);
    if (!material) {
      material = createClay({
        hex: isBlush ? "#FFFFFF" : MATERIAL_HEX[name],
        map: isBlush ? original.map : null,
        transparent: isBlush,
        depthWrite: !isBlush,
        vertexColors: !isBlush,
        side: THREE.DoubleSide,
        ...(name === "Eyes" && {
          roughness: 0.32,
          specularIntensity: 0.3,
          wrap: 0.1,
          gloss: 0.055,
        }),
        ...(name === "Tongue" && { roughness: 0.45 }),
        // Catchlights are drawn, not simulated, so keep them pure white.
        ...(name === "Eyes_Highlight" && { emissive: "#FFFFFF", emissiveIntensity: 1 }),
      });
      material.name = name;
      materials.set(name, material);
    }
    mesh.material = material;
    mesh.castShadow = !isBlush;
    mesh.receiveShadow = !["Cheek_Blush", "Eyes", "Eyes_Highlight", "Mouth"].includes(name);
    mesh.renderOrder = isBlush ? 1 : 0;
    mesh.frustumCulled = false;
  }

  return {
    root,
    meshes,
    earL: root.getObjectByName("Ear_L") ?? null,
    earR: root.getObjectByName("Ear_R") ?? null,
  };
}

function buildAccessories(source: THREE.Object3D) {
  const root = source.clone(true);
  const materials = new Map<string, THREE.MeshPhysicalMaterial>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const original = mesh.material as THREE.MeshStandardMaterial;
    let material = materials.get(original.name);
    if (!material) {
      material = createClay({ roughness: original.roughness, side: THREE.DoubleSide });
      material.color.copy(original.color);
      material.name = original.name;
      materials.set(original.name, material);
    }
    mesh.material = material;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  return { root };
}

export type MochiProps = ThreeElements["group"] & {
  expression?: MochiExpression;
  /** Bump to replay the same expression's reaction. */
  reactionKey?: number;
  accessory?: AccessoryId | null;
};

export function Mochi({
  expression = "neutral",
  reactionKey = 0,
  accessory = null,
  ...props
}: MochiProps) {
  const character = useGLTF(CHARACTER_URL, DRACO_PATH);
  const extras = useGLTF(ACCESSORIES_URL, DRACO_PATH);
  const rig = useMemo(() => buildCharacter(character.scene), [character.scene]);
  const acc = useMemo(() => buildAccessories(extras.scene), [extras.scene]);

  const group = useRef<THREE.Group>(null);
  const accessoryRoot = useRef<THREE.Group>(null);
  const weights = useRef<Record<Morph, number>>({
    Blink: 0,
    Happy: 0,
    Excited: 0,
    Sleepy: 0,
    Surprised: 0,
  });
  const idle = useRef({ nextBlink: 2.2, blinkAt: -1, nextTwitch: 1.6, twitchAt: -1, twitchSide: 1 });
  const time = useRef(0);
  const accScale = useRef<Record<string, number>>({});
  const reaction = useRef({
    s: 0,
    y: 0,
    vs: 0,
    vy: 0,
    steps: null as ReactionStep[] | null,
    index: 0,
  });

  useEffect(() => {
    const current = reaction.current;
    const steps = REACTIONS[expression];
    if (!steps || reducedMotion()) {
      current.steps = null;
      return;
    }
    current.steps = steps;
    current.index = 0;
    current.vs = 0;
    current.vy = 0;
  }, [expression, reactionKey]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20);
    const t = (time.current += dt);
    const calm = reducedMotion();

    // --- expression weights -------------------------------------------------
    const activeMorph = expression === "neutral" ? null : EXPRESSION_MORPH[expression];
    const w = weights.current;
    for (const morph of MORPHS) {
      const speed = morph === "Sleepy" ? 5 : morph === "Surprised" ? 22 : 13;
      w[morph] = THREE.MathUtils.damp(w[morph], activeMorph === morph ? 1 : 0, speed, dt);
    }

    // --- one-shot squash / stretch / hop spring --------------------------------
    const r = reaction.current;
    const SUBSTEPS = 8;
    if (r.steps) {
      const step = r.steps[r.index];
      const targetS = step.s ?? 0;
      const targetY = step.y ?? 0;
      const h = dt / SUBSTEPS;
      for (let i = 0; i < SUBSTEPS; i++) {
        r.vs += (-step.config.tension * (r.s - targetS) - step.config.friction * r.vs) * h;
        r.s += r.vs * h;
        r.vy += (-step.config.tension * (r.y - targetY) - step.config.friction * r.vy) * h;
        r.y += r.vy * h;
      }
      const tolS = targetS === 0 ? 0.001 : 0.05;
      const tolY = targetY === 0 ? 0.001 : 0.02;
      if (
        Math.abs(r.s - targetS) < tolS &&
        Math.abs(r.y - targetY) < tolY &&
        Math.abs(r.vs) < 0.6 &&
        Math.abs(r.vy) < 0.6
      ) {
        r.s = targetS;
        r.y = targetY;
        r.vs = 0;
        r.vy = 0;
        r.index += 1;
        if (r.index >= r.steps.length) r.steps = null;
      }
    } else {
      r.s = THREE.MathUtils.damp(r.s, 0, 14, dt);
      r.y = THREE.MathUtils.damp(r.y, 0, 14, dt);
      if (Math.abs(r.s) < 0.0005) r.s = 0;
      if (Math.abs(r.y) < 0.0005) r.y = 0;
    }
    const squash = Math.max(r.s, 0);
    const stretch = Math.max(-r.s, 0);

    // --- idle blink (eyes only) ---------------------------------------------
    const life = idle.current;
    const eyesOpen = expression !== "blink" && expression !== "sleepy";
    if (t > life.nextBlink) {
      life.blinkAt = eyesOpen ? t : -1;
      life.nextBlink = t + 2.6 + Math.random() * 3;
    }
    const b = life.blinkAt < 0 ? 1 : (t - life.blinkAt) / 0.22;
    const autoBlink = b < 1 && !calm ? Math.sin(Math.PI * b) ** 0.7 : 0;

    // --- morph targets --------------------------------------------------------
    for (const mesh of rig.meshes) {
      const influences = mesh.morphTargetInfluences;
      const dictionary = mesh.morphTargetDictionary;
      if (!influences || !dictionary) continue;
      const isEye = EYE_MESHES.has(mesh.name);
      const keep = isEye ? 1 - autoBlink : 1;
      for (const morph of MORPHS) influences[dictionary[morph]] = w[morph] * keep;
      if (isEye) influences[dictionary.Blink] = THREE.MathUtils.lerp(w.Blink, 1, autoBlink);
      influences[dictionary.Squash] = squash;
      influences[dictionary.Stretch] = stretch;
    }

    // --- breathing, hop, ear twitch -------------------------------------------
    const sleepy = w.Sleepy;
    const rate = THREE.MathUtils.lerp(2.1, 1.15, sleepy);
    const breath = calm ? 0 : Math.sin(t * rate) * THREE.MathUtils.lerp(0.011, 0.02, sleepy);
    if (group.current) {
      group.current.scale.set(
        BASE_SCALE * (1 - breath * 0.4),
        BASE_SCALE * (1 + breath),
        BASE_SCALE * (1 - breath * 0.4),
      );
      group.current.position.y = Math.max(r.y, 0) * BASE_SCALE;
      const sway = calm
        ? 0
        : Math.sin(t * 9) * 0.035 * w.Excited + Math.sin(t * 0.9) * 0.02 * sleepy;
      group.current.rotation.z = THREE.MathUtils.damp(group.current.rotation.z, sway, 10, dt);
    }
    if (t > life.nextTwitch) {
      life.twitchAt = t;
      life.twitchSide = Math.random() < 0.5 ? -1 : 1;
      life.nextTwitch = t + 2.2 + Math.random() * 3.5;
    }
    const k = life.twitchAt < 0 ? 1 : (t - life.twitchAt) / 0.5;
    const twitch = k < 1 && !calm ? Math.sin(k * Math.PI * 4) * (1 - k) * 0.17 : 0;
    if (rig.earL && rig.earR) {
      rig.earL.rotation.y = life.twitchSide > 0 ? twitch : 0;
      rig.earR.rotation.y = life.twitchSide < 0 ? -twitch : 0;
      rig.earL.rotation.z = life.twitchSide > 0 ? -twitch * 0.5 : 0;
      rig.earR.rotation.z = life.twitchSide < 0 ? twitch * 0.5 : 0;
    }

    // --- accessories follow the crown through squash, stretch and pops -------
    if (accessoryRoot.current) {
      const bulge = 1 + r.s * 0.11;
      accessoryRoot.current.scale.set(
        bulge,
        1 - (r.s > 0 ? 0.17 : 0.1275) * r.s,
        bulge,
      );
      const children =
        acc.root.getObjectByName("Accessories")?.children ?? acc.root.children;
      for (const child of children) {
        const wanted = accessory && ACCESSORY_NODE[accessory] === child.name ? 1 : 0;
        const v = (accScale.current[child.name] = THREE.MathUtils.damp(
          accScale.current[child.name] ?? 0,
          wanted,
          14,
          dt,
        ));
        child.visible = v > 0.02;
        child.scale.setScalar(Math.max(v, 0.001));
        child.position.y = (1 - v) * (child.name === "Glasses" ? 1.6 : 2.3);
      }
    }
  });

  return (
    <group {...props}>
      <group ref={group} name="mochi">
        <primitive object={rig.root} />
        <group ref={accessoryRoot}>
          <primitive object={acc.root} />
        </group>
      </group>
    </group>
  );
}

useGLTF.preload(CHARACTER_URL, DRACO_PATH);
useGLTF.preload(ACCESSORIES_URL, DRACO_PATH);
