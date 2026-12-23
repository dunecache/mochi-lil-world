import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { REFERENCE } from '../data/reference'
import { VIEW_ORDER, VIEWS, type ViewName } from '../data/views'
import { useDemoStore } from '../store/useDemoStore'

/** The original sheet drawing, standing in the scene at Mochi's origin and scaled to the same units. */
export function ReferenceOverlay() {
  const urls = useMemo(() => Object.fromEntries(VIEW_ORDER.map((v) => [v, REFERENCE[v].src])) as Record<ViewName, string>, [])
  const textures = useTexture(urls)
  const view = useDemoStore((s) => s.view)
  const mesh = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>(null)
  const crop = view ? REFERENCE[view] : null

  useMemo(() => {
    for (const t of Object.values(textures)) {
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 4
    }
  }, [textures])

  useFrame(({ camera }) => {
    const m = mesh.current
    if (!m) return
    const { overlay, overlayOpacity } = useDemoStore.getState()
    let aligned = 0
    if (view) {
      const off = Math.atan2(camera.position.x, camera.position.z) - VIEWS[view].azimuth
      const wrapped = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))
      aligned = 1 - THREE.MathUtils.smoothstep(wrapped, 0.02, 0.2) // only once the camera has arrived
    }
    m.visible = overlay && aligned > 0
    m.material.opacity = overlayOpacity * aligned
    m.quaternion.copy(camera.quaternion)
  })

  if (!crop || !view) return null
  const [w, h] = crop.size
  const width = w / crop.scale
  const height = h / crop.scale
  return (
    <mesh ref={mesh} renderOrder={1000} raycast={() => null} visible={false}>
      <planeGeometry
        key={view}
        args={[width, height]}
        onUpdate={(g) => {
          if (g.userData.placed) return
          g.userData.placed = true
          g.translate(width / 2 - crop.origin[0] / crop.scale, crop.origin[1] / crop.scale - height / 2, 0)
        }}
      />
      <meshBasicMaterial map={textures[view]} transparent depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}
