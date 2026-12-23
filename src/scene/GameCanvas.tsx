import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { AccessoryId } from "../game/progression";
import { terrainHeight } from "../world/terrain";
import { Mochi, type MochiExpression } from "./Mochi";
import { Island } from "./Island";
import { Sky } from "./Sky";
import { Water } from "./Water";
import { Terrain } from "../world/Terrain";

const SPAWN_Y = terrainHeight(0, 0) + 0.02;

export interface GameCanvasProps {
  expression?: MochiExpression;
  reactionKey?: number;
  accessory?: AccessoryId | null;
}

export function GameCanvas({
  expression = "neutral",
  reactionKey = 0,
  accessory = null,
}: GameCanvasProps) {
  return (
    <Canvas
      flat
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ fov: 35, position: [0, 2.8, 7.2] }}
    >
      <fog attach="fog" args={["#DDF3F7", 30, 95]} />
      {/* Studio three-point rig from the Mochi showcase, calibrated so lit clay reads as the palette hex. */}
      <hemisphereLight args={["#ADB6B1", "#FFE7BE", 1.82]} />
      <directionalLight
        position={[-1.9, 6.2, 4.4]}
        intensity={1.58}
        color="#FFFDFA"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-camera-near={0.5}
        shadow-camera-far={30}
      />
      <directionalLight position={[2.2, 1.0, 6]} intensity={1.01} color="#EFF2FF" />
      <directionalLight position={[1.6, 3.4, -5]} intensity={0.8} color="#FFFAF2" />

      <Sky />
      <Water />
      <Terrain />
      <Island />

      <Mochi
        position={[0, SPAWN_Y, 0]}
        expression={expression}
        reactionKey={reactionKey}
        accessory={accessory}
      />

      <OrbitControls
        target={[0, 1.15, -0.3]}
        enablePan={false}
        minDistance={2.2}
        maxDistance={18}
        maxPolarAngle={Math.PI / 2 - 0.05}
      />
    </Canvas>
  );
}
