import { useRef, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { HamsterModel } from "../components/HamsterModel";
import { useGameStore } from "../store";
import { stateOf } from "../game/herMachine";
import { live } from "../world/useIslandStore";
import { footing } from "./layout";

/** Same model scale as Mochi (see Explorer MOCHI), so she reads as a peer. */
const HER_SCALE = 0.46;
/** How far behind Mochi she trails while following. */
const FOLLOW_OFFSET = 0.85;
/** How far behind/above Mochi she rides while carried. */
const CARRY_OFFSET = 0.34;
const CARRY_LIFT = 1.05;
const REST_RADIUS = 1.8;
const BOB_AMOUNT = 0.012;
const GROUND_OFFSET = 0.15;

/** Her — Mochiko follower.
 * Position: follows player at a fixed offset; carries with player; rests at cottage spot (COTTAGE + offset).
 * Model: same owner GLB (HamsterModel) with pink/flower accessory (no color-only distinction — uses FlowerCrown + tag in UI).
 * States mirror Softness: soft (idle/look) / stiff (slow) / cracked (nap/sleep pose) / dormant (needs kiss — low position + revival animation).
 * Emotions driven by soft/dormant and kiss event (from store). */
export function Her({
  restPos = [0.9, 10.35, -2.7], // waits OUTSIDE cottage door (front +Z, ~0.7 past door)
}: { restPos?: [number, number, number] }) {
  const group = useRef<THREE.Group>(null);
  const softness = useGameStore((s) => s.softness);
  const carry = useGameStore((s) => s.carry);
  const state = useMemo(() => stateOf(softness), [softness]);
  const smooches = useGameStore((s) => s.smooches);
  const kissTick = useGameStore((s) => s.kissedAt); // drives revival expression

  // Follow Mochi when not carried; rest outside cottage door when near it
  useFrame(({ clock }, rawDelta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(rawDelta, 0.1);
    const t = clock.getElapsedTime();
    const bob = Math.sin(t * 1.2) * BOB_AMOUNT;

    const restX = restPos[0];
    const restZ = restPos[2];
    const nearRest = Math.hypot(g.position.x - restX, g.position.z - restZ) < REST_RADIUS;
    const nearCottage = Math.abs(live.x) < 3 && Math.abs(live.z + 5) < 3;
    const resting = !carry && nearCottage && nearRest;

    let tx: number;
    let tz: number;
    let ty: number;
    let damping: number;
    let face: number;

    if (carry) {
      tx = live.x - Math.sin(live.heading) * CARRY_OFFSET;
      tz = live.z - Math.cos(live.heading) * CARRY_OFFSET;
      ty = live.y + CARRY_LIFT + bob;
      damping = 14;
      face = live.heading;
    } else if (resting) {
      tx = restX;
      tz = restZ;
      ty = restPos[1] + bob;
      damping = 12;
      face = Math.atan2(live.x - tx, live.z - tz);
    } else {
      tx = live.x - Math.sin(live.heading) * FOLLOW_OFFSET;
      tz = live.z - Math.cos(live.heading) * FOLLOW_OFFSET;
      ty = live.y + GROUND_OFFSET + bob;
      damping = 5;
      face = live.heading;
    }

    const k = 1 - Math.exp(-dt * damping);
    g.position.x += (tx - g.position.x) * k;
    g.position.z += (tz - g.position.z) * k;
    // Grounded followers track the terrain under their actual position (bridges, hills, star island).
    if (!carry && !resting) {
      ty = footing(g.position.x, g.position.z).y + GROUND_OFFSET + bob;
    }
    g.position.y += (ty - g.position.y) * k;

    const turnTo = Math.atan2(Math.sin(face - g.rotation.y), Math.cos(face - g.rotation.y));
    g.rotation.y += turnTo * (1 - Math.exp(-dt * 8));

    // Publish her position for journal proximity and effects without React re-renders.
    live.hx = g.position.x;
    live.hy = g.position.y;
    live.hz = g.position.z;
    live.hHeading = g.rotation.y;
  });

  return (
    <group ref={group} name="her" position={restPos} /* waits outside — never enters cottage */>
      <group scale={HER_SCALE}>
        {/* Same GLB as Mochi; accessory = flower crown to distinguish from player (not color-only) */}
        <HamsterModel
          inspect={false}
          worn={smooches >= 1 ? ['FlowerCrown'] : []}
          onPet={() => { /* kiss / pet handled by Explorer */ }}
          onPickupStart={() => {}}
          onPickupEnd={() => {}}
        />
      </group>
      {/* Revival glow when recently kissed from Dormant */}
      {state === "dormant" && kissTick > 0 && (
        <mesh position={[0, 0.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.28, 0.4, 24]} />
          <meshBasicMaterial color="#ffdde8" transparent opacity={0.5} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}
