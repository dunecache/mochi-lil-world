import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { palette } from "../world/palette";
import { Mochi } from "./Mochi";

export function GameCanvas() {
  return (
    <Canvas
      flat
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ fov: 35, position: [0, 1.25, 4.2] }}
    >
      <color attach="background" args={[palette.sky]} />
      <fog attach="fog" args={[palette.sky, 14, 30]} />
      <hemisphereLight args={["#FFF4E6", "#CFE8B8", 2.3]} />
      <directionalLight
        position={[4, 7, 5]}
        color="#FFE2B8"
        intensity={1.7}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-normalBias={0.03}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />

      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[6, 64]} />
        <meshStandardMaterial color={palette.grass} roughness={1} />
      </mesh>

      <Mochi position={[0, 0.02, 0]} />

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
