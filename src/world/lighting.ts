/** Colour keys for the island as it warms from morning through golden hour to dusk. */
export interface Atmosphere {
  top: string
  mid: string
  low: string
  haze: string
  fog: string
  glow: string
  lamp: string
  lampPower: number
  sun: string
  sunIntensity: number
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  deep: string
  water: string
  shallow: string
  pond: string
  pondLight: string
  cloudSun: string
  cloudShade: string
}

const KEYS: { at: number; value: Atmosphere }[] = [
  {
    at: 0,
    value: {
      top: '#93CEF0',
      mid: '#BFE6F5',
      low: '#F6F3E6',
      haze: '#E6F3EE',
      fog: '#E6F3EE',
      glow: '#FFCF7D',
      lamp: '#FFD488',
      lampPower: 1.25,
      sun: '#FFF0D0',
      sunIntensity: 1.85,
      hemiSky: '#EAF3FF',
      hemiGround: '#F6E2C4',
      hemiIntensity: 1.86,
      deep: '#84C9E2',
      water: '#9FD8E8',
      shallow: '#C6EFE8',
      pond: '#A4DEEB',
      pondLight: '#CDF3EF',
      cloudSun: '#FFFCF2',
      cloudShade: '#DDE9F6',
    },
  },
  {
    at: 3,
    value: {
      top: '#86BFE8',
      mid: '#F2D7B4',
      low: '#FFE6BD',
      haze: '#F6E2C4',
      fog: '#F6E2C4',
      glow: '#FFC16B',
      lamp: '#FFCD7A',
      lampPower: 1.5,
      sun: '#FFCF8A',
      sunIntensity: 2.05,
      hemiSky: '#F3E4FF',
      hemiGround: '#F7D3A6',
      hemiIntensity: 1.78,
      deep: '#7BAFCB',
      water: '#9ACBD3',
      shallow: '#D8E7CC',
      pond: '#9CCFD4',
      pondLight: '#E9E7C8',
      cloudSun: '#FFECD2',
      cloudShade: '#E8D8E8',
    },
  },
  {
    at: 6,
    value: {
      top: '#56558C',
      mid: '#9C7FB4',
      low: '#F2B69C',
      haze: '#D6AFC0',
      fog: '#D6AFC0',
      glow: '#FFB45E',
      lamp: '#FFC46B',
      lampPower: 2.05,
      sun: '#FFB27A',
      sunIntensity: 1.3,
      hemiSky: '#A6A4DC',
      hemiGround: '#B58C86',
      hemiIntensity: 1.42,
      deep: '#4F5884',
      water: '#737AAB',
      shallow: '#D5A7B8',
      pond: '#7D7FB0',
      pondLight: '#E6B7B8',
      cloudSun: '#F5C8A8',
      cloudShade: '#8A7FA8',
    },
  },
]

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = rgb(a)
  const [br, bg, bb] = rgb(b)
  const c = (x: number, y: number) => Math.round(x + (y - x) * t)
  return `#${[c(ar, br), c(ag, bg), c(ab, bb)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`
}

/** Smoothly blend the palette for a star count (0..6). */
export function atmosphereFor(count: number): Atmosphere {
  const n = Math.max(0, Math.min(6, count))
  let i = 0
  while (i < KEYS.length - 2 && n > KEYS[i + 1].at) i++
  const a = KEYS[i]
  const b = KEYS[i + 1]
  const t = Math.max(0, Math.min(1, (n - a.at) / (b.at - a.at)))
  const out: Record<string, number | string> = {}
  for (const key of Object.keys(a.value) as (keyof Atmosphere)[]) {
    const x = a.value[key]
    const y = b.value[key]
    if (typeof x === 'number') out[key] = x + ((y as number) - x) * t
    else out[key] = mixHex(x, y as string, t)
  }
  return out as unknown as Atmosphere
}
