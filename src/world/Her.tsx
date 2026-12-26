import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { HamsterModel } from "../components/HamsterModel";
import { CareIcon } from "../components/CareIcon";
import {
  CARE_BUBBLE_FIRST_MS,
  CARE_BUBBLE_GAP_MS,
  CARE_BUBBLE_RADIUS,
  CARE_BUBBLE_SHOW_MS,
  canShowCareCue,
  type CareMomentId,
} from "../game/care";
import { faceToward } from "../game/kissMotion";
import { useGameStore } from "../store";
import { live, useIslandStore } from "../world/useIslandStore";
import { footing } from "./layout";
import { sampleKiss } from "./kissLive";
import { sampleGift } from "./giftLive";
import { sampleCare } from "./careLive";
import { HER_REST, isHerResting } from "./herRest";

/** Same model scale as Mochi (see Explorer MOCHI), so she reads as a peer. */
const HER_SCALE = 0.46;
/** How far behind Mochi she trails while following. */
const FOLLOW_OFFSET = 1.05;
/** Slightly to his right so she isn't glued to his heels / blocking the camera view. */
const FOLLOW_SIDE = 0.65;
/** How far behind/above Mochi she rides while carried. */
const CARRY_OFFSET = 0.34;
const CARRY_LIFT = 1.05;
const BOB_AMOUNT = 0.012;
const GROUND_OFFSET = 0.15;

/** Her — Mochiko follower.
 * Position: follows player at a fixed offset; carries with player; rests at cottage spot (COTTAGE + offset).
 * Model: same owner GLB (HamsterModel) with pink/flower accessory (no color-only distinction — uses FlowerCrown + tag in UI).
 * States mirror Softness: soft (idle/look) / stiff (slow) / cracked (nap/sleep pose) / dormant (needs kiss — low position + revival animation).
 * Emotions driven by soft/dormant and kiss event (from store). */
export function Her({
  restPos = HER_REST, // waits OUTSIDE cottage door (front +Z, ~0.7 past door)
}: { restPos?: [number, number, number] }) {
  const group = useRef<THREE.Group>(null);
  const model = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const carry = useGameStore((s) => s.carry);
  const smooches = useGameStore((s) => s.smooches);
  const [bubble, setBubble] = useState<{ id: CareMomentId; visible: boolean } | null>(null);
  const bubbleTiming = useRef({
    bubble: null as CareMomentId | null,
    visible: false,
    shownUntil: 0,
    hideAt: 0,
    nextAt: performance.now() + CARE_BUBBLE_FIRST_MS,
    index: 0,
  });

  useEffect(() => {
    const timing = bubbleTiming.current;
    const eligibleFor = (id: CareMomentId | null, now: number) => {
      const store = useGameStore.getState();
      const island = useIslandStore.getState();
      const unfinished =
        id === null
          ? store.careMoments.some((moment) => !store.careDone.includes(moment))
          : store.careMoments.includes(id) && !store.careDone.includes(id);
      const nearby = Math.hypot(live.x - live.hx, live.z - live.hz) < CARE_BUBBLE_RADIUS;
      const paused = island.paused || island.mode !== "walk";
      const kiss = sampleKiss(now);
      const gift = sampleGift(now);
      const care = sampleCare(now);
      const busy =
        Boolean(kiss && !kiss.frame.done) ||
        Boolean(gift && !gift.frame.done) ||
        Boolean(care && !care.frame.done);
      return {
        ok: canShowCareCue({ unfinished, nearby, paused, busy }),
        store,
      };
    };
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (timing.bubble !== null) {
        if (timing.visible && (now >= timing.shownUntil || !eligibleFor(timing.bubble, now).ok)) {
          timing.visible = false;
          timing.hideAt = now + 350;
          setBubble({ id: timing.bubble, visible: false });
        }
        if (!timing.visible && now >= timing.hideAt) {
          timing.bubble = null;
          setBubble(null);
        }
      }
      if (now < timing.nextAt || timing.bubble !== null) return;
      const { ok, store } = eligibleFor(null, now);
      if (!ok) {
        timing.nextAt = now + 2000;
        return;
      }
      const unfinished = store.careMoments.filter((id) => !store.careDone.includes(id));
      const id = unfinished[timing.index % unfinished.length];
      timing.bubble = id;
      timing.visible = true;
      timing.index += 1;
      timing.shownUntil = now + CARE_BUBBLE_SHOW_MS;
      timing.nextAt = now + CARE_BUBBLE_GAP_MS;
      setBubble({ id, visible: true });
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  useFrame(({ clock }, rawDelta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(rawDelta, 0.1);
    const t = clock.getElapsedTime();
    const bob = Math.sin(t * 1.2) * BOB_AMOUNT;

    const nowMs = performance.now();
    const kiss = sampleKiss(nowMs);
    const cue = kiss?.cue ?? null;
    const frame = kiss?.frame ?? null;
    const gift = sampleGift(nowMs);
    const giftFrame = gift && !gift.frame.done ? gift.frame : null;
    const gifting = Boolean(giftFrame);
    const care = sampleCare(nowMs);
    const careFrame = care && !care.frame.done ? care.frame : null;
    const nearKiss = cue?.mode === "near";
    const carryKiss = cue?.mode === "carry";
    const farKiss = cue?.mode === "far";
    const riding = carry || carryKiss;

    const restX = restPos[0];
    const restZ = restPos[2];
    const resting =
      !riding &&
      !gifting &&
      !nearKiss &&
      !farKiss &&
      isHerResting({ px: live.x, pz: live.z, hx: g.position.x, hz: g.position.z, carry });

    let tx: number;
    let tz: number;
    let ty: number;
    let damping: number;
    let face: number;

    if (farKiss) {
      // Hold position while the heart crosses so cue.to stays aligned.
      tx = g.position.x;
      tz = g.position.z;
      ty = footing(tx, tz).y + GROUND_OFFSET + bob;
      damping = 1;
      face = Math.atan2(live.x - tx, live.z - tz);
    } else if (nearKiss) {
      const calm = cue?.calm ?? false;
      if (calm || !cue?.spot) {
        tx = g.position.x;
        tz = g.position.z;
      } else {
        tx = cue.spot.x;
        tz = cue.spot.z;
        if (frame) {
          const ax = tx - live.x;
          const az = tz - live.z;
          const al = Math.hypot(ax, az) || 1;
          const away = frame.recoil * 0.22;
          tx += (ax / al) * away;
          tz += (az / al) * away;
        }
      }
      ty = footing(tx, tz).y + GROUND_OFFSET + bob;
      damping = calm ? 10 : 16;
      face = Math.atan2(live.x - tx, live.z - tz);
    } else if (riding) {
      tx = live.x - Math.sin(live.heading) * CARRY_OFFSET;
      tz = live.z - Math.cos(live.heading) * CARRY_OFFSET;
      ty = live.y + CARRY_LIFT + bob + (carryKiss && frame ? frame.hop * 0.05 : 0) + (giftFrame ? giftFrame.hop * 0.08 : 0) + (careFrame ? careFrame.hop * 0.08 : 0);
      damping = 14;
      // Keep her facing forward on Mochi's shoulders; during a kiss or gift she turns toward him.
      face = carryKiss || gifting
        ? faceToward(g.position.x, g.position.z, live.x, live.z, live.heading)
        : live.heading;
    } else if (gifting) {
      // Pause and turn to Mochi while she accepts the flower.
      tx = g.position.x;
      tz = g.position.z;
      ty = footing(tx, tz).y + GROUND_OFFSET + bob + (giftFrame ? giftFrame.hop * 0.22 : 0) + (careFrame ? careFrame.hop * 0.22 : 0);
      damping = 16;
      face = Math.atan2(live.x - tx, live.z - tz);
    } else if (resting) {
      tx = restX;
      tz = restZ;
      ty = restPos[1] + bob + (careFrame ? careFrame.hop * 0.12 : 0);
      damping = 12;
      face = Math.atan2(live.x - tx, live.z - tz);
    } else {
      const cos = Math.cos(live.heading);
      const sin = Math.sin(live.heading);
      tx = live.x - sin * FOLLOW_OFFSET + cos * FOLLOW_SIDE;
      tz = live.z - cos * FOLLOW_OFFSET - sin * FOLLOW_SIDE;
      ty = live.y + GROUND_OFFSET + bob;
      damping = 5;
      face = live.heading;
    }

    const k = 1 - Math.exp(-dt * damping);
    g.position.x += (tx - g.position.x) * k;
    g.position.z += (tz - g.position.z) * k;
    // Grounded followers track the terrain under their actual position (bridges, hills, star island).
    if (!riding && !resting) {
      const lift =
        (frame ? frame.tiptoe * 0.08 + frame.hop * 0.14 : 0) +
        (giftFrame ? giftFrame.hop * 0.22 : 0) +
        (careFrame ? careFrame.hop * 0.22 : 0);
      ty = footing(g.position.x, g.position.z).y + GROUND_OFFSET + bob + lift;
    }
    g.position.y += (ty - g.position.y) * k;

    const turnTo = Math.atan2(Math.sin(face - g.rotation.y), Math.cos(face - g.rotation.y));
    const turnSpeed = nearKiss || farKiss || carryKiss || gifting ? 11 : 8;
    g.rotation.y += turnTo * (1 - Math.exp(-dt * turnSpeed));

    if (model.current) {
      const m = model.current;
      const sY =
        (frame ? 1 - 0.08 * frame.anticipation - 0.1 * frame.squash : 1) *
        (giftFrame ? 1 + 0.05 * giftFrame.hop : 1);
      const sXZ = 1 / Math.sqrt(Math.max(0.6, sY));
      m.rotation.y =
        (frame ? frame.twirl * Math.PI * 2 : 0) +
        (giftFrame ? giftFrame.twirl * Math.PI * 2 : 0);
      m.rotation.x =
        (frame ? frame.lean * 0.28 : 0) + (giftFrame ? giftFrame.lean * 0.18 : 0);
      m.scale.set(HER_SCALE * sXZ, HER_SCALE * sY, HER_SCALE * sXZ);
    }

    if (ring.current) {
      const showRing = Boolean(cue?.revived && frame && frame.ring > 0);
      ring.current.visible = showRing;
      if (showRing && frame) {
        ring.current.scale.setScalar(1 + frame.ring * 1.4);
        const mat = ring.current.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - frame.ring) * 0.8;
      }
    }

    // Publish her position for journal proximity and effects without React re-renders.
    live.hx = g.position.x;
    live.hy = g.position.y;
    live.hz = g.position.z;
    live.hHeading = g.rotation.y;
  });

  return (
    <group ref={group} name="her" position={restPos} /* waits outside — never enters cottage */>
      <group ref={model} scale={HER_SCALE}>
        {/* Same GLB as Mochi; accessory = flower crown to distinguish from player (not color-only) */}
        <HamsterModel
          inspect={false}
          kissRole="mochiko"
          worn={smooches >= 1 ? ['FlowerCrown'] : []}
          onPet={() => { /* kiss / pet handled by Explorer */ }}
          onPickupStart={() => {}}
          onPickupEnd={() => {}}
        />
      </group>
      {/* Gentle need bubble above her head when a care moment is unfinished */}
      {bubble !== null && (
        <Html
          center
          position={[0, 1.6, 0]}
          zIndexRange={[5, 0]}
          style={{ pointerEvents: "none" }}
        >
          <div
            aria-hidden="true"
            className={`flex items-center justify-center rounded-full border-[1.5px] border-line bg-card px-2 py-1.5 text-cocoa shadow-sm transition-opacity duration-300 ${bubble.visible ? "opacity-100" : "opacity-0"}`}
          >
            <CareIcon id={bubble.id} className="size-5" />
          </div>
        </Html>
      )}
      {/* Revival glow driven by the kiss cue's revived flag */}
      <mesh ref={ring} position={[0, 0.85, 0]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.28, 0.4, 24]} />
        <meshBasicMaterial color="#FFD978" transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}
