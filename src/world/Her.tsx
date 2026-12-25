import { useRef, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { HamsterModel } from "../components/HamsterModel";
import { useGameStore } from "../store";
import { stateOf } from "../game/herMachine";

/** Her — Mochiko follower.
 * Position: follows player at a fixed offset; carries with player; rests at cottage spot (COTTAGE + offset).
 * Model: same owner GLB (HamsterModel) with pink/flower accessory (no color-only distinction — uses FlowerCrown + tag in UI).
 * States mirror Softness: soft (idle/look) / stiff (slow) / cracked (nap/sleep pose) / dormant (needs kiss — low position + revival animation).
 * Emotions driven by soft/dormant and kiss event (from store). */
export function Her({
  restPos = [0.9, 10.3, -2.3], // near cottage door at COTTAGE_Y (~10.4), front +Z offset
}: { restPos?: [number, number, number] }) {
  const group = useRef<THREE.Group>(null);
  const softness = useGameStore((s) => s.softness);
  const carry = useGameStore((s) => s.carry);
  const state = useMemo(() => stateOf(softness), [softness]);
  const smooches = useGameStore((s) => s.smooches);
  const kissTick = useGameStore((s) => s.kissedAt); // drives revival expression


  // Softness -> pose (model handles expressions)
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    // Gentle idle sway (same family as companion)
    const t = clock.getElapsedTime();
    g.position.y = Math.sin(t * 1.2) * 0.012 + (carry ? 1.35 : 0.0);
    // Slight yaw toward camera when idle (soft)
    g.rotation.y = Math.sin(t * 0.3) * 0.05;
  });

  return (
    <group ref={group} name="her" position={carry ? [0.3, 1.35, 0.4] : restPos}>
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
