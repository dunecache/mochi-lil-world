/**
 * Environment simulation: pure state for the day/night cycle and weather.
 * One shared clock drives sun position, sky colours, wind sway and rain, so
 * every effect stays in agreement. Scaled by the quality manager at the
 * render layer (rain off on Low / reduced-motion); this module only decides
 * what the weather *is*, never how it is drawn.
 */

export type Weather = 'clear' | 'breeze' | 'rain'

export interface EnvironmentState {
  /** 0..1 through the day: 0.25 = 06:00 sunrise, 0.75 = 18:00 sunset. */
  dayT: number
  weather: Weather
  /** Seconds left in the current rain spell. */
  weatherT: number
  /** Seconds until the weather next changes. */
  nextChangeIn: number
  /** Smoothed rain intensity 0..1 (ramps in/out, never snaps). */
  rain: number
  /** Wind strength multiplier for foliage sway and rain slant. */
  wind: number
  clock: number
}

/** A full day lasts eight minutes: long enough to feel alive, short enough to see dusk. */
export const DAY_LENGTH_SECONDS = 480

export interface EnvOptions {
  reducedMotion: boolean
}

export function createEnvironment(startDayT = 0.34): EnvironmentState {
  return { dayT: startDayT, weather: 'clear', weatherT: 0, nextChangeIn: 75, rain: 0, wind: 0.8, clock: 0 }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export function stepEnvironment(s: EnvironmentState, dt: number, rng: () => number, opts: EnvOptions): void {
  s.clock += dt
  if (!opts.reducedMotion) s.dayT = (s.dayT + dt / DAY_LENGTH_SECONDS) % 1

  s.nextChangeIn -= dt
  if (s.weather === 'clear') {
    s.rain = Math.max(0, s.rain - dt / 3)
    if (s.nextChangeIn <= 0 && !opts.reducedMotion) {
      if (rng() < 0.35) {
        // A fresh breeze: no rain, but the grass/tall things sway harder.
        s.weather = 'breeze'
        s.weatherT = 30 + rng() * 30
      } else {
        s.weather = 'rain'
        s.weatherT = 45 + rng() * 45 // a shower lasts roughly a minute
      }
      s.nextChangeIn = s.weatherT
    }
  } else if (s.weather === 'breeze') {
    s.rain = Math.max(0, s.rain - dt / 3)
    s.weatherT -= dt
    if (s.weatherT <= 0) {
      s.weather = 'clear'
      s.nextChangeIn = 90 + rng() * 150
    }
  } else {
    s.weatherT -= dt
    // Ramp in over 3 s, out over the last 4 s.
    const target = s.weatherT > 4 ? Math.min(1, s.rain + dt / 3) : Math.max(0, s.rain - dt / 4)
    s.rain = opts.reducedMotion ? 0 : target
    if (s.weatherT <= 0) {
      s.weather = 'clear'
      s.nextChangeIn = 120 + rng() * 180
    }
  }

  const gustTarget =
    (0.75 + 0.4 * Math.sin(s.clock * 0.13) + 0.25 * Math.sin(s.clock * 0.041 + 1.7) + s.rain * 0.9 + (s.weather === 'breeze' ? 1.1 : 0)) *
    (opts.reducedMotion ? 0.35 : 1)
  s.wind += (gustTarget - s.wind) * Math.min(dt * 0.8, 1)
}

export interface SunPose {
  /** -1 (midnight) .. 1 (noon). */
  elevation: number
  /** Radians the sun travels around the sky, east to west. */
  azimuth: number
  /** 0 in daylight, 1 in deep night. */
  nightness: number
}

export function sunPose(dayT: number): SunPose {
  const hours = ((dayT % 1) + 1) % 1 * 24
  const dayFrac = (hours - 6) / 12
  const elevation = Math.sin(dayFrac * Math.PI)
  return {
    elevation,
    azimuth: dayFrac * Math.PI,
    nightness: 1 - smooth(-0.12, 0.14, elevation),
  }
}

/**
 * Per-region atmosphere tint: a whisper of colour lent to the fog/haze when
 * Mochi is inside a region, so each place feels a touch different (cool
 * grove shade, lilac starlight, warm beach). Keyed by region id.
 */
export const REGION_TINTS: Record<string, string> = {
  grove: '#9FD8B4',
  stars: '#B79AE6',
  beach: '#FFE0B0',
  pond: '#A8E0E8',
  meadow: '#FFD9E8',
  garden: '#DFF3C8',
  strawberry: '#FFC9C9',
  cottage: '#FFE4C4',
  'whispering-meadow': '#E4E8A8',
  'mushroom-forest': '#6FA98B',
  'crystal-creek': '#A8DCF0',
  'hidden-blue': '#7FB8E8',
  'ancient-hollow': '#A9B8C8',
}

export const tintForRegion = (regionId: string | null | undefined): string | null =>
  regionId ? (REGION_TINTS[regionId] ?? null) : null

/** Night palette the day sky blends toward (matches the dusk keys in lighting.ts). */
export const NIGHT = {
  top: '#232A52',
  mid: '#3D4069',
  low: '#6E5F7E',
  haze: '#55597A',
  fog: '#4E5270',
  sun: '#AFC0FF',
}
