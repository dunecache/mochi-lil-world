import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mochiAudio } from '../audio/mochi'
import { KISS_FAR_ARRIVAL_MS, KISS_FAR_LAUNCH_MS } from '../game/kiss'
import { fx } from './fx'
import { heartShape, puffy } from './kit'
import { clearKissCue, sampleKiss } from './kissLive'
import { live } from './useIslandStore'

function emitHearts(x: number, y: number, z: number, count: number, power: number, revived: boolean) {
  if (revived) {
    const pink = Math.ceil(count / 2)
    const gold = Math.floor(count / 2)
    fx.emit({ kind: 'heart', x, y, z, count: pink, power })
    if (gold > 0) fx.emit({ kind: 'heart', x, y, z, count: gold, power, color: '#FFD978' })
  } else {
    fx.emit({ kind: 'heart', x, y, z, count, power })
  }
}

/** Owns beat-timed kiss audio/particles and the far-kiss heart in flight. */
export default function KissDirector() {
  const heart = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => puffy(heartShape(1), 0.34, 0.12), [])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true }), [])
  const state = useRef({ lastCueId: 0, contactFired: false, trailAt: 0 })

  useEffect(
    () => () => {
      clearKissCue()
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  useFrame(() => {
    const now = performance.now()
    const active = sampleKiss(now)
    const mesh = heart.current
    const s = state.current

    if (!active) {
      if (mesh) mesh.visible = false
      s.lastCueId = 0
      s.contactFired = false
      return
    }

    const { cue, frame } = active
    if (s.lastCueId !== cue.id) {
      s.lastCueId = cue.id
      s.contactFired = false
      s.trailAt = 0
      material.color.set(cue.revived ? '#FFD978' : '#F598A5')
    }

    if (frame.contact && !s.contactFired) {
      s.contactFired = true
      const count = cue.calm ? 4 : cue.revived ? 12 : 8
      const power = cue.revived ? 1.1 : 1

      if (cue.mode === 'far') {
        const at = cue.to ?? cue.from
        mochiAudio.play(cue.revived ? 'revive' : 'chirp')
        emitHearts(at.x, at.y, at.z, count, power, cue.revived)
        fx.emit({ kind: 'sparkle', x: at.x, y: at.y, z: at.z, count: cue.calm ? 4 : 8, power: 1 })
      } else {
        const x = (live.x + live.hx) / 2
        const y = (live.y + live.hy) / 2 + 0.45
        const z = (live.z + live.hz) / 2
        mochiAudio.play(cue.revived ? 'revive' : 'mwah')
        emitHearts(x, y, z, count, power, cue.revived)
      }
    }

    const elapsed = now - cue.startedAt
    const flying =
      cue.mode === 'far' &&
      !cue.calm &&
      cue.to !== null &&
      elapsed >= KISS_FAR_LAUNCH_MS &&
      elapsed < KISS_FAR_ARRIVAL_MS

    if (mesh) {
      if (flying && cue.to) {
        const t = Math.max(
          0,
          Math.min(1, (elapsed - KISS_FAR_LAUNCH_MS) / (KISS_FAR_ARRIVAL_MS - KISS_FAR_LAUNCH_MS)),
        )
        const dx = cue.to.x - cue.from.x
        const dy = cue.to.y - cue.from.y
        const dz = cue.to.z - cue.from.z
        const dist = Math.hypot(dx, dz)
        const arc = Math.sin(t * Math.PI) * Math.min(2.2, Math.max(0.6, dist * 0.18))
        const x = cue.from.x + dx * t
        const y = cue.from.y + dy * t + arc
        const z = cue.from.z + dz * t
        const pulse = 0.14 + 0.03 * Math.sin(t * Math.PI * 8)
        mesh.position.set(x, y, z)
        mesh.rotation.set(0, t * Math.PI * 4, 0)
        mesh.scale.setScalar(pulse)
        mesh.visible = true
        if (now >= s.trailAt) {
          s.trailAt = now + 90
          fx.emit({
            kind: 'sparkle',
            x,
            y,
            z,
            count: 1,
            power: 0.5,
            color: cue.revived ? '#FFD978' : '#FFD7E0',
          })
        }
      } else {
        mesh.visible = false
      }
    }

    if (frame.done) clearKissCue(cue.id)
  })

  return (
    <mesh
      ref={heart}
      geometry={geometry}
      material={material}
      visible={false}
      frustumCulled={false}
      raycast={() => {}}
    />
  )
}
