import { useRef, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { HamsterModel } from "../components/HamsterModel";
import { useGameStore } from "../store";
import { stateOf } from "../game/herMachine";
import { live } from "../world/useIslandStore";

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
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    // Gentle sway
    g.position.y = Math.sin(t * 1.2) * 0.012 + (carry ? 1.35 : 0.0);
    g.rotation.y = Math.sin(t * 0.3) * 0.05;
    if (!carry) {
      const tx = live.x + Math.sin(live.heading) * -0.8;
      const tz = live.z + Math.cos(live.heading) * -0.8;
      const targetY = live.y + 0.15;
      // Lerp toward player with soft delay; snap back to rest when close to cottage door
      const restX = restPos[0], restZ = restPos[2];
      const nearRest = Math.hypot(g.position.x - restX, g.position.z - restZ) < 1.8;
      const nearCottage = Math.abs(live.x) < 3 && Math.abs(live.z + 5) < 3;
      if (nearCottage && nearRest) {
        g.position.x = restX; g.position.z = restZ; g.position.y = restPos[1];
      } else {
        g.position.x += (tx - g.position.x) * 0.06;
        g.position.z += (tz - g.position.z) * 0.06;
        g.position.y += (targetY - g.position.y) * 0.06;
      }
    }
  });

  return (
    <group ref={group} name="her" position={carry ? [0.3, 1.35, 0.4] : restPos} /* waits outside — never enters cottage */>
      <group position={carry ? [0, 0, 0] : [0, 0, 0]}>
        <group scale={0.95}>
          {/* Same GLB as Mochi; accessory = flower crown to distinguish from player (not color-only) */}
          <HamsterModel
            inspect={false}
            worn={smooches >= 1 ? (['FlowerCrown'] as ('FlowerCrown')[]) : (['None' as any])}
            onPet={() => { /* kiss / pet handled by Explorer */ }}
            onPickupStart={() => {}}
            onPickupEnd={() => {}}
          />
        </group>
      </group>
      {/* Revival glow when recently kissed from Dormant */}
      {state === "dormant" && kissTick > 0 && (
        <mesh position={[0, 1.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.5, 0.7, 24]} />
          <meshBasicMaterial color="#ffdde8" transparent opacity={0.5} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}
