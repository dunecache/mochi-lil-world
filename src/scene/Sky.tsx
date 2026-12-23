import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { createClay } from "./clay";

const SKY_RADIUS = 85;

const skyVertex = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFragment = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  varying vec3 vDirection;
  void main() {
    float t = smoothstep(-0.04, 0.62, vDirection.y);
    gl_FragColor = vec4(mix(uHorizon, uTop, t), 1.0);
  }
`;

const CLOUD_COUNT = 7;
const PUFFS_PER_CLOUD = 5;
const PUFF_TOTAL = CLOUD_COUNT * PUFFS_PER_CLOUD;

interface Puff {
  x: number;
  y: number;
  z: number;
  scale: [number, number, number];
  speed: number;
}

function buildPuffs(): Puff[] {
  const puffs: Puff[] = [];
  const clouds: [number, number, number, number][] = [
    // x, y, z, drift speed — kept low near the horizon so they sit in the spawn frame
    [-28, 5.0, -36, 0.3],
    [22, 5.6, -42, 0.24],
    [22, 4.4, -22, 0.28],
    [-40, 4.2, -20, 0.22],
    [7, 6.6, -50, 0.18],
    [36, 5.2, -32, 0.26],
    [-10, 5.2, -54, 0.2],
  ];
  for (let c = 0; c < CLOUD_COUNT; c++) {
    const [cx, cy, cz, speed] = clouds[c];
    for (let p = 0; p < PUFFS_PER_CLOUD; p++) {
      const angle = (p / PUFFS_PER_CLOUD) * Math.PI * 2 + c;
      const spread = p === 0 ? 0 : 0.9 + 0.35 * Math.sin(c * 3 + p * 2);
      const sx = p === 0 ? 1.7 : 1.2 + 0.25 * Math.cos(c + p);
      const sy = p === 0 ? 1.05 : 0.82 + 0.12 * Math.sin(c * 2 + p);
      puffs.push({
        x: cx + Math.cos(angle) * spread * 2.1,
        y: cy + (p === 0 ? 0.2 : 0.3 * Math.sin(p * 2.3 + c)),
        z: cz + Math.sin(angle) * spread * 1.1,
        scale: [sx, sy, sx],
        speed,
      });
    }
  }
  return puffs;
}

function CloudPuffs() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => new THREE.SphereGeometry(1, 10, 7), []);
  const material = useMemo(
    () => createClay({ hex: "#FFFDF8", roughness: 1, wrap: 0.6, gloss: 0 }),
    [],
  );
  const puffs = useMemo(() => buildPuffs(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    puffs.forEach((puff, i) => {
      dummy.position.set(puff.x, puff.y, puff.z);
      dummy.scale.set(...puff.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [puffs, dummy]);

  useFrame((_, rawDelta) => {
    const mesh = ref.current;
    if (!mesh) return;
    const dt = Math.min(rawDelta, 1 / 20);
    puffs.forEach((puff, i) => {
      puff.x += puff.speed * dt;
      if (puff.x > 56) puff.x -= 112;
      dummy.position.set(puff.x, puff.y, puff.z);
      dummy.scale.set(...puff.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, PUFF_TOTAL]}
      frustumCulled={false}
      castShadow={false}
      receiveShadow={false}
    />
  );
}

export function Sky() {
  const uniforms = useMemo(
    () => ({
      // Raw sRGB values: the dome shader writes straight to the flat sRGB target.
      uTop: { value: new THREE.Vector3(0x8f / 255, 0xd3 / 255, 0xee / 255) },
      uHorizon: { value: new THREE.Vector3(0xe4 / 255, 0xf6 / 255, 0xf8 / 255) },
    }),
    [],
  );

  return (
    <>
      <mesh frustumCulled={false}>
        <sphereGeometry args={[SKY_RADIUS, 32, 20]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
          uniforms={uniforms}
          vertexShader={skyVertex}
          fragmentShader={skyFragment}
        />
      </mesh>
      <CloudPuffs />
    </>
  );
}
