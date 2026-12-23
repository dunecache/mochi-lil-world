/**
 * A sense of time, not merely a lighting effect. Different creatures wake and sleep by the
 * clock, the underwater world glows at night, and rain briefly rearranges the land above.
 */

export type Weather = 'clear' | 'rain'
export type Phase = 'morning' | 'afternoon' | 'evening' | 'night'

export const PHASES: Phase[] = ['morning', 'afternoon', 'evening', 'night']

/** `t01` is the fraction of a full day, 0 = midnight. */
export function phaseAt(t01: number): Phase {
  const t = ((t01 % 1) + 1) % 1
  if (t < 0.25) return 'morning'
  if (t < 0.5) return 'afternoon'
  if (t < 0.75) return 'evening'
  return 'night'
}

export function phaseLabel(t01: number): string {
  return PHASES[PHASES.indexOf(phaseAt(t01))]
}

/** 0 at noon, 1 deep at night — drives bioluminescence and glowing mushrooms. */
export function bioluminescence(t01: number): number {
  const t = ((t01 % 1) + 1) % 1
  return 0.5 + 0.5 * Math.cos(t * Math.PI * 2)
}

export interface WeatherEffects {
  /** Puddles spread wider. */
  puddleScale: number
  /** Creek currents run stronger. */
  currentBoost: number
  /** More creatures stir. */
  creatureBoost: number
  /** Tint applied to distant haze. */
  fogTint: string
}

export function weatherEffects(weather: Weather): WeatherEffects {
  if (weather === 'rain') {
    return { puddleScale: 1.6, currentBoost: 1.35, creatureBoost: 1.15, fogTint: '#9FB6C0' }
  }
  return { puddleScale: 1, currentBoost: 1, creatureBoost: 1, fogTint: '#E6F3EE' }
}
