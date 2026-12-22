import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useRef } from 'react'
import type { Mesh } from 'three'

function SpinningMochi() {
  const mesh = useRef<Mesh>(null)

  useFrame((_, delta) => {
    if (mesh.current) mesh.current.rotation.y += delta
  })

  return (
    <mesh ref={mesh} position={[0, 0.5, 0]}>
      <sphereGeometry args={[1, 48, 48]} />
      <meshStandardMaterial color="#f7c6d9" roughness={0.45} />
    </mesh>
  )
}

function App() {
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas shadows camera={{ position: [3, 2, 4], fov: 45 }}>
        <color attach="background" args={['#fdf6f9']} />
        <ambientLight intensity={0.6} />
        <directionalLight position={[5, 6, 3]} intensity={1.5} castShadow />
        <SpinningMochi />
        <mesh receiveShadow position={[0, -0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[20, 20]} />
          <meshStandardMaterial color="#f3e8ee" />
        </mesh>
        <OrbitControls />
      </Canvas>
    </div>
  )
}

export default App
