import * as THREE from 'three'
import {
  BRIDGE, COTTAGE, DOCK, LIGHTHOUSE, MAIN_PATH, PATHS, POND_LEVEL, STAIR, STARS, STREAM, beachMask, pathEdge, pondDist, pondEdge, onSand, rim, sandLine, shoreline, starsRim, streamDist, terrain, zoneById, type XZ,
} from './layout'
import { seeded } from './random'

/** Half the width of the painted square, in units. */
export const SPAN = 54
export const BEDS: { at: XZ; w: number; d: number }[] = [
  { at: [4.6, -29.9], w: 7, d: 2.3 },
  { at: [4.6, -33.6], w: 7, d: 2.3 },
  { at: [12.8, -29.9], w: 7, d: 2.3 },
  { at: [12.8, -33.6], w: 7, d: 2.3 },
]

const TAU = Math.PI * 2

/**
 * Paints the island from above onto a canvas: grass washes, sand, paths and soil.
 * The terrain wears it as a texture, and the map in the corner shows the same picture.
 */
export function paintIsland(size: number, shade: { x: number; z: number; r: number }[]) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  const k = size / (SPAN * 2)
  g.setTransform(k, 0, 0, k, size / 2, size / 2) // draw in world units from here on
  const rng = seeded(7)

  const wash = (x: number, z: number, r: number, colour: string, alpha: number, core = 0) => {
    const w = g.createRadialGradient(x, z, r * core, x, z, r)
    w.addColorStop(0, colour)
    w.addColorStop(1, colour + '00')
    g.globalAlpha = alpha
    g.fillStyle = w
    g.beginPath()
    g.arc(x, z, r, 0, TAU)
    g.fill()
    g.globalAlpha = 1
  }

  // --- grass ---------------------------------------------------------------
  g.fillStyle = '#B7E394'
  g.fillRect(-SPAN, -SPAN, SPAN * 2, SPAN * 2)
  for (let i = 0; i < 420; i++) {
    const r = rng.range(1.5, 6)
    wash(rng.range(-50, 50), rng.range(-50, 50), r, rng.pick(['#CFF0AE', '#C6EBA6', '#A6DA8C', '#DDF2AE']), rng.range(0.25, 0.6))
  }
  const zone = (id: keyof typeof zoneById, r: number, colour: string, alpha: number, core = 0.4) => wash(...zoneById[id].at, r, colour, alpha, core)
  zone('garden', 15, '#C6EDAA', 0.8)
  zone('cottage', 17, '#D6F1AE', 0.7)
  zone('meadow', 16, '#DAF0A6', 0.75)
  zone('strawberry', 15, '#CEEBA0', 0.7)
  zone('grove', 14, '#9AD6B0', 0.95, 0.5)
  zone('pond', 14, '#B5E6B0', 0.7)

  // Small brush marks give the grass a hand-painted grain.
  for (let i = 0; i < 9000; i++) {
    const x = rng.range(-50, 50)
    const z = rng.range(-50, 50)
    const l = rng.range(0.12, 0.34)
    g.strokeStyle = rng() < 0.5 ? '#E8F8C6' : '#98CE80'
    g.globalAlpha = rng.range(0.12, 0.34)
    g.lineWidth = rng.range(0.05, 0.1)
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(x, z)
    g.quadraticCurveTo(x + l * 0.4, z - l * 0.6, x + l * 0.2, z - l)
    g.stroke()
  }
  // Fallen petals under the meadow.
  for (let i = 0; i < 900; i++) {
    const a = rng() * TAU
    const r = Math.sqrt(rng()) * 14
    g.globalAlpha = rng.range(0.4, 0.8)
    g.fillStyle = rng.pick(['#F9B9C4', '#FFF6DE', '#FBDD84', '#D9C4F0'])
    g.beginPath()
    g.ellipse(-28 + Math.cos(a) * r, 5 + Math.sin(a) * r, rng.range(0.05, 0.11), rng.range(0.04, 0.07), a, 0, TAU)
    g.fill()
  }
  g.globalAlpha = 1

  // --- beach ----------------------------------------------------------------
  // Painted per direction so the sand follows the coast; the inner edge wanders.
  const ringShape = (radius: (a: number) => number) => {
    g.beginPath()
    for (let i = 0; i <= 260; i++) {
      const a = -0.18 + (i / 260) * 1.95
      const r = radius(a)
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    for (let i = 260; i >= 0; i--) {
      const a = -0.18 + (i / 260) * 1.95
      g.lineTo(Math.cos(a) * 60, Math.sin(a) * 60)
    }
    g.closePath()
  }

  for (const [grow, colour] of [[-0.55, '#CFE0A0'], [0, '#F3DDB4'], [1.1, '#FBE9C6']] as const) {
    ringShape((a) => sandLine(a) + grow)
    g.fillStyle = colour
    g.fill()
  }
  g.save()
  ringShape(sandLine)
  g.clip()
  for (let i = 0; i < 160; i++) wash(rng.range(8, 52), rng.range(4, 52), rng.range(1, 4), rng.pick(['#FFF3D8', '#F1D6A6']), 0.35)
  for (let i = 0; i < 2600; i++) {
    g.globalAlpha = 0.5
    g.fillStyle = rng.pick(['#E9CB9A', '#FFF8E6', '#EFC3A8'])
    g.fillRect(rng.range(8, 52), rng.range(4, 52), 0.07, 0.07)
  }
  g.globalAlpha = 1
  g.restore()
  // wet sand, then the shallows
  const wet = (inset: number, colour: string, alpha: number) => {
    ringShape((a) => shoreline(a) - inset * beachMask(a) + (1 - beachMask(a)) * 4)
    g.globalAlpha = alpha
    g.fillStyle = colour
    g.fill()
    g.globalAlpha = 1
  }
  wet(1.5, '#EACFA0', 0.55)
  wet(0.6, '#DDBE92', 0.55)
  wash(...LIGHTHOUSE, 7.5, '#C9E3A0', 0.95, 0.35)

  // --- paths ------------------------------------------------------------------
  const lay = (grow: number, colour: string, wander: number, where: (x: number, z: number) => boolean = () => true) => {
    const r = seeded(21)
    g.fillStyle = colour
    for (const p of PATHS)
      for (const [x, z] of p.points) {
        if (!where(x, z)) continue
        g.beginPath()
        g.ellipse(x + r.range(-1, 1) * wander, z + r.range(-1, 1) * wander, p.half + grow + r.range(-1, 1) * wander, p.half + grow + r.range(-1, 1) * wander, 0, 0, TAU)
        g.fill()
      }
  }
  // On turf the path has a darker grassy lip; on the beach it is only trodden sand.
  g.globalAlpha = 0.5
  lay(0.34, '#A2D184', 0.12, (x, z) => !onSand(x, z))
  g.globalAlpha = 1
  lay(0.14, '#E2C795', 0.08, (x, z) => !onSand(x, z))
  lay(0.12, '#F3DDB3', 0.1, (x, z) => onSand(x, z))
  lay(-0.08, '#F5DFB4', 0.08)
  g.globalAlpha = 0.55
  lay(-0.62, '#FCEBC9', 0.14)
  g.globalAlpha = 1
  for (const p of PATHS)
    for (const [x, z] of p.points)
      for (let i = 0; i < 3; i++) {
        g.globalAlpha = 0.75
        g.fillStyle = rng.pick(['#E3C592', '#FFF6DF', '#D9BB8C'])
        g.beginPath()
        g.ellipse(x + rng.range(-1, 1) * p.half * 0.85, z + rng.range(-1, 1) * p.half * 0.85, rng.range(0.05, 0.13), rng.range(0.04, 0.09), rng() * 3, 0, TAU)
        g.fill()
      }
  g.globalAlpha = 1

  // --- strawberry beds and cottage yard ------------------------------------------
  for (const b of BEDS) {
    g.fillStyle = '#A8CF7C'
    g.beginPath()
    g.roundRect(b.at[0] - b.w / 2 - 0.45, b.at[1] - b.d / 2 - 0.45, b.w + 0.9, b.d + 0.9, 0.9)
    g.fill()
  }
  wash(COTTAGE[0], COTTAGE[1], 6.2, '#94C67C', 0.55, 0.6)
  wash(COTTAGE[0], COTTAGE[1] + 4.6, 2.6, '#F5DFB4', 0.9, 0.35)

  // --- banks of the pond and stream --------------------------------------------------
  const pond = (grow: number) => {
    g.beginPath()
    for (let i = 0; i <= 90; i++) {
      const [x, z] = pondEdge((i / 90) * TAU)
      const dx = x - zoneById.pond.at[0]
      const dz = z - zoneById.pond.at[1]
      const l = Math.hypot(dx, dz)
      g.lineTo(x + (dx / l) * grow, z + (dz / l) * grow)
    }
    g.closePath()
  }
  const stream = (w: number, colour: string) => {
    g.strokeStyle = colour
    g.lineWidth = w
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.beginPath()
    STREAM.forEach(([x, z]) => g.lineTo(x, z))
    g.stroke()
  }
  for (const [grow, colour] of [[0.75, '#D9DFA6'], [0.4, '#EAD6A6'], [-0.5, '#C9D9C0'], [-1.8, '#A9D6D6']] as const) {
    stream(2 + grow * 2, colour)
    pond(grow)
    g.fillStyle = colour
    g.fill()
  }

  // --- soft contact shade under trees and buildings, baked in ------------------------
  g.globalCompositeOperation = 'multiply'
  for (const s of shade) wash(s.x, s.z, s.r, '#8FB38A', 0.6, 0.15)
  wash(...LIGHTHOUSE, 4.2, '#B7A88F', 0.6, 0.4)
  g.globalCompositeOperation = 'source-over'

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.flipY = false
  return { canvas, texture }
}

/** The corner map: the painted ground cut to the coastline, with water and landmarks drawn in. */
export function drawMap(ground: HTMLCanvasElement, target: HTMLCanvasElement) {
  const size = target.width
  const g = target.getContext('2d')!
  const k = size / (MAP_SPAN * 2)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, size, size)
  g.setTransform(k, 0, 0, k, size / 2 - MAP_CENTRE[0] * k, size / 2 - MAP_CENTRE[1] * k)
  const coast = (grow: number) => {
    g.beginPath()
    for (let i = 0; i <= 240; i++) {
      const a = (i / 240) * TAU
      const r = Math.min(rim(a), shoreline(a)) + grow
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.closePath()
  }
  g.fillStyle = '#C6EFE8'
  coast(3.4)
  g.fill()
  g.fillStyle = '#B58A68'
  coast(0.7)
  g.fill()
  g.save()
  coast(0)
  g.clip()
  g.drawImage(ground, -SPAN, -SPAN, SPAN * 2, SPAN * 2)
  // hill shading from the terrain itself, light from the south-west
  for (let x = -48; x < 48; x += 1.2)
    for (let z = -48; z < 48; z += 1.2) {
      const slope = terrain(x - 0.6, z + 0.6) - terrain(x + 0.6, z - 0.6)
      if (pathEdge(x, z) < 0 || pondDist(x, z) < 1 || streamDist(x, z) < 2) continue
      g.globalAlpha = Math.min(Math.abs(slope) * 0.32, 0.3)
      g.fillStyle = slope < 0 ? '#FFFBE0' : '#4E8A62'
      g.fillRect(x - 0.6, z - 0.6, 1.25, 1.25)
    }
  g.globalAlpha = 1
  g.restore()
  g.fillStyle = '#8FD3E6'
  g.beginPath()
  for (let i = 0; i <= 60; i++) g.lineTo(...(pondEdge((i / 60) * TAU) as [number, number]))
  g.fill()
  g.strokeStyle = '#8FD3E6'
  g.lineWidth = 1.7
  g.lineCap = 'round'
  g.beginPath()
  STREAM.forEach(([x, z]) => g.lineTo(x, z))
  g.stroke()
  const plank = (a: XZ, b: XZ, w: number) => {
    g.strokeStyle = '#B9835A'
    g.lineWidth = w
    g.lineCap = 'butt'
    g.beginPath()
    g.moveTo(...(a as [number, number]))
    g.lineTo(...(b as [number, number]))
    g.stroke()
  }
  plank([BRIDGE.x, BRIDGE.z - BRIDGE.half], [BRIDGE.x, BRIDGE.z + BRIDGE.half], 2.4)
  plank(DOCK.from, DOCK.to, 2.2)
  // cloud steps and the floating island
  g.fillStyle = '#FFFFFF'
  for (let i = 0; i < STAIR.points.length; i += 5) {
    g.beginPath()
    g.arc(...(STAIR.points[i] as [number, number]), 1.15, 0, TAU)
    g.fill()
  }
  for (const [grow, colour] of [[1, '#B79CC9'], [0, '#C9E3B0']] as const) {
    g.fillStyle = colour
    g.beginPath()
    for (let i = 0; i <= 60; i++) {
      const a = (i / 60) * TAU
      g.lineTo(STARS.x + Math.cos(a) * (starsRim(a) + grow), STARS.z + Math.sin(a) * (starsRim(a) + grow))
    }
    g.fill()
  }
}
export const MAP_SPAN = 58
export const MAP_CENTRE: XZ = [-3, -6]
export const onMap = (x: number, z: number): [number, number] => [((x - MAP_CENTRE[0]) / (MAP_SPAN * 2) + 0.5) * 100, ((z - MAP_CENTRE[1]) / (MAP_SPAN * 2) + 0.5) * 100]
export { MAIN_PATH, POND_LEVEL }
