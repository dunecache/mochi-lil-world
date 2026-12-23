import { createEnvironment, type EnvironmentState } from '../game/environment'

/** The one environment clock, stepped by Climate and read by Rain/wind. */
export const envLive: { state: EnvironmentState } = { state: createEnvironment() }

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
