import type * as THREE from 'three'
import type { FlowerKind } from './flowers'
import { daisy, spire, tulip } from './flora'

const BUILDERS: Record<FlowerKind, () => THREE.BufferGeometry> = {
  daisyWhite: () => daisy(['#FFF3E4', '#FFFDF7'], '#FFD063', 0.9, 9),
  daisyYellow: () => daisy(['#FFCF63', '#FFE08A'], '#F0A25A', 0.8, 8),
  daisyPink: () => daisy(['#F48FA2', '#FBB9C2'], '#FFE39A', 1.0, 7, 1.15),
  daisyLilac: () => daisy(['#B79AE6', '#D9C6F6'], '#FFE39A', 0.95, 7, 1.1),
  tulipCoral: () => tulip(['#F0817A', '#FBB0A2']),
  spireLilac: () => spire(['#AF93E0', '#D8C5F5']),
}

/** Builds a fresh clay flower geometry for the given kind (same models as the decorative scatter). */
export function flowerGeometry(kind: FlowerKind): THREE.BufferGeometry {
  return BUILDERS[kind]()
}
