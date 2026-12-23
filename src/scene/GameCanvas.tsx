import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { AccessoryId } from "../game/progression";
import { palette } from "../world/palette";
import { Mochi, type MochiExpression } from "./Mochi";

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
      camera={{ fov: 35, position: [0, 1.25, 4.2] }}
    >
      <color attach="background" args={[palette.sky]} />
      <fog attach="fog" args={[palette.sky, 14, 30]} />
      {/* Studio three-point rig from the Mochi showcase, calibrated so lit clay reads as the palette hex. */}
      <hemisphereLight args={["#ADB6B1", "#FFE7BE", 1.82]} />
      <directionalLight
        position={[-1.9, 6.2, 4.4]}
        intensity={1.58}
        color="#FFFDFA"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
      />
      <directionalLight position={[2.2, 1.0, 6]} intensity={1.01} color="#EFF2FF" />
      <directionalLight position={[1.6, 3.4, -5]} intensity={0.8} color="#FFFAF2" />

      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[6, 64]} />
        <meshStandardMaterial color={palette.grass} roughness={1} />
      </mesh>

      <Mochi
        position={[0, 0.02, 0]}
        expression={expression}
        reactionKey={reactionKey}
        accessory={accessory}
      />

      <OrbitControls
        target={[0, 0.5, 0]}
        enablePan={false}
        minDistance={2.2}
        maxDistance={8}
        maxPolarAngle={Math.PI / 2 - 0.05}
      />
    </Canvas>
  );
}
