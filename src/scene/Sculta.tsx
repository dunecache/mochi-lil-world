import { useGLTF } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { createClay } from "./clay";

const clayCache = new WeakMap<THREE.Material, THREE.MeshPhysicalMaterial>();

function clayFromStandard(original: THREE.MeshStandardMaterial) {
  let material = clayCache.get(original);
  if (!material) {
    const emissiveStrength = original.emissive
      ? original.emissive.r + original.emissive.g + original.emissive.b
      : 0;
    material = createClay({
      hex: `#${original.color.getHexString()}`,
      roughness: original.roughness,
      wrap: 0.4,
      gloss: 0.03,
      side: THREE.FrontSide,
      ...(emissiveStrength > 0 && {
        emissive: original.emissive.clone(),
        emissiveIntensity: original.emissiveIntensity,
      }),
    });
    material.name = original.name;
    clayCache.set(original, material);
  }
  return material;
}

/** Load a Sculta-built prop and swap its materials for the soft-clay look. */
export function usePreparedModel(name: string) {
  const gltf = useGLTF(`/models/${name}.glb`);
  return useMemo(() => {
    const root = gltf.scene.clone(true);
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = clayFromStandard(mesh.material as THREE.MeshStandardMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });
    return root;
  }, [gltf.scene]);
}

export type ClayModelProps = ThreeElements["group"] & { name: string };

/** Single placed prop (e.g. the cottage). */
export function ClayModel({ name, ...props }: ClayModelProps) {
  const root = usePreparedModel(name);
  return (
    <group {...props}>
      <primitive object={root} />
    </group>
  );
}

export interface Placement {
  x: number;
  y: number;
  z: number;
  rotY?: number;
  scale?: number;
}

interface ScatterProps {
  name: string;
  placements: Placement[];
  /** Restrict to specific mesh nodes inside the GLB (e.g. only the rock from props.glb). */
  only?: readonly string[];
  castShadow?: boolean;
}

export function Scatter({ name, placements, only, castShadow = true }: ScatterProps) {
  const root = usePreparedModel(name);

  const entries = useMemo(() => {
    root.updateMatrixWorld(true);
    const list: {
      geometry: THREE.BufferGeometry;
      material: THREE.Material;
      matrices: THREE.Matrix4[];
    }[] = [];
    const quat = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const scale = new THREE.Vector3();

    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (only && !only.includes(mesh.name)) return;
      const local = mesh.matrixWorld.clone();
      const matrices = placements.map((p) => {
        const s = p.scale ?? 1;
        scale.set(s, s, s);
        quat.setFromAxisAngle(up, p.rotY ?? 0);
        const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), quat, scale);
        return m.multiply(local);
      });
      list.push({
        geometry: mesh.geometry,
        material: mesh.material as THREE.Material,
        matrices,
      });
    });
    return list;
  }, [root, placements, only]);

  return (
    <>
      {entries.map((entry, i) => (
        <InstancedBatch
          key={i}
          geometry={entry.geometry}
          material={entry.material}
          matrices={entry.matrices}
          castShadow={castShadow}
        />
      ))}
    </>
  );
}

function InstancedBatch({
  geometry,
  material,
  matrices,
  castShadow,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  castShadow: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, matrices.length]}
      castShadow={castShadow}
      receiveShadow
    />
  );
}
