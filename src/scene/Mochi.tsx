import { useGLTF } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";
import { useEffect } from "react";
import type { Mesh } from "three";

const MOCHI_URL = "/models/mochi.glb";

export function Mochi(props: ThreeElements["group"]) {
  const { scene } = useGLTF(MOCHI_URL);

  useEffect(() => {
    scene.traverse((object) => {
      if ((object as Mesh).isMesh) {
        object.castShadow = true;
        object.receiveShadow = false;
      }
    });
  }, [scene]);

  return <primitive object={scene} {...props} />;
}

useGLTF.preload(MOCHI_URL);
