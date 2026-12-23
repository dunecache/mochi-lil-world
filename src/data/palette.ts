/** Exact sRGB palette from the brief. `materials` are the material names inside the GLB / stage. */
export const PARTS = {
  fur: { label: 'Main fur', hex: '#F2B878', materials: ['Body_MainFur'] },
  light: { label: 'Light fur', hex: '#FFF0D9', materials: ['Belly_LightFur', 'Tail'] },
  ears: { label: 'Inner ears', hex: '#F598A5', materials: ['Ears_Inner'] },
  nose: { label: 'Nose', hex: '#F58C9C', materials: ['Nose'] },
  paws: { label: 'Paws/feet', hex: '#F3A5A8', materials: ['Paws_Feet'] },
  eyes: { label: 'Eyes', hex: '#392522', materials: ['Eyes', 'Eyes_Highlight'] },
  blush: { label: 'Cheek blush', hex: '#F598A5', materials: ['Cheek_Blush'] },
  grass: { label: 'Grass', hex: '#BFE6A0', materials: ['Grass'] },
  sky: { label: 'Sky', hex: '#BFE6F5', materials: ['Sky'] },
  water: { label: 'Water', hex: '#9FD8E8', materials: ['Water'] },
} as const

export type PartId = keyof typeof PARTS

export const CHARACTER_PARTS: PartId[] = ['fur', 'light', 'ears', 'nose', 'paws', 'eyes', 'blush']
export const STAGE_PARTS: PartId[] = ['grass', 'sky', 'water']

export const STUDIO_CREAM = '#FAF3E8'

/** Base colour per GLB material. Colours outside the palette table were sampled from the expression sheet. */
export const MATERIAL_HEX: Record<string, string> = {
  Body_MainFur: PARTS.fur.hex,
  Belly_LightFur: PARTS.light.hex,
  Tail: PARTS.light.hex,
  Ears_Inner: PARTS.ears.hex,
  Nose: PARTS.nose.hex,
  Paws_Feet: PARTS.paws.hex,
  Eyes: PARTS.eyes.hex,
  Mouth: PARTS.eyes.hex,
  Eyes_Highlight: '#FFFFFF',
  Mouth_Cavity: '#8E2F33',
  Tongue: '#F58C9C',
  Teeth: '#FFFDF8',
}

export const partOfMaterial = (material: string): PartId | null =>
  (Object.keys(PARTS) as PartId[]).find((id) => (PARTS[id].materials as readonly string[]).includes(material)) ?? null
