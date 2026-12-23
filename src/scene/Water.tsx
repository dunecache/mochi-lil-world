import { useMemo } from "react";
import { createClay } from "./clay";
import { palette } from "../world/palette";
import { WATER_LEVEL } from "../world/terrain";

export function Water() {
  const material = useMemo(
    () => createClay({ hex: palette.water, roughness: 0.45, wrap: 0.5, gloss: 0.06 }),
    [],
  );

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WATER_LEVEL, 0]} material={material} receiveShadow>
      <circleGeometry args={[80, 72]} />
    </mesh>
  );
}
