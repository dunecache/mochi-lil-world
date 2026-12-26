import type { SoundName } from './synth'
import { useGameStore } from '../store'

let ctx: AudioContext | null = null
let unlocked = false
let hooked = false

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!Ctor) return null
    try {
      ctx = new Ctor()
    } catch {
      return null
    }
  }
  return ctx
}

function hookGesture() {
  if (hooked || typeof window === 'undefined') return
  hooked = true
  const gesture = () => {
    unlocked = true
    const c = audioContext()
    if (c && c.state === 'suspended') void c.resume()
  }
  window.addEventListener('pointerdown', gesture, { passive: true })
  window.addEventListener('keydown', gesture)
}

type ToneOptions = {
  from: number
  to?: number
  duration: number
  type?: OscillatorType
  volume?: number
  delay?: number
}

function tone({ from, to = from, duration, type = 'sine', volume = 0.08, delay = 0 }: ToneOptions) {
  const c = audioContext()
  if (!c) return
  const start = c.currentTime + delay
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(Math.max(1, from), start)
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), start + Math.min(0.015, duration / 3))
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  osc.connect(gain).connect(c.destination)
  osc.start(start)
  osc.stop(start + duration + 0.02)
}

const RECIPES: Record<SoundName, (depthMeters: number) => void> = {
  footstep: () => tone({ from: 150, to: 95, duration: 0.045, type: 'triangle', volume: 0.035 }),
  boing: () => tone({ from: 330, to: 170, duration: 0.16, type: 'triangle', volume: 0.07 }),
  munch: () => tone({ from: 190, to: 105, duration: 0.09, type: 'square', volume: 0.035 }),
  pickup: (depth) => {
    const scale = 1 - Math.min(0.24, Math.max(0, depth) * 0.01)
    tone({ from: 880 * scale, duration: 0.09, type: 'sine', volume: 0.06 })
    tone({ from: 1320 * scale, duration: 0.14, type: 'sine', volume: 0.055, delay: 0.07 })
  },
  splash: () => tone({ from: 360, to: 1100, duration: 0.18, type: 'sine', volume: 0.05 }),
  dive: (depth) => {
    const scale = 1 - Math.min(0.28, Math.max(0, depth) * 0.011)
    tone({ from: 310 * scale, to: 135 * scale, duration: 0.24, type: 'sine', volume: 0.05 })
    tone({ from: 480 * scale, to: 260 * scale, duration: 0.16, type: 'sine', volume: 0.028, delay: 0.06 })
  },
  bubble: (depth) => {
    const scale = 1 - Math.min(0.3, Math.max(0, depth) * 0.012)
    tone({ from: 380 * scale, to: 680 * scale, duration: 0.09, type: 'sine', volume: 0.024 })
  },
  star: () => {
    tone({ from: 1320, duration: 0.12, type: 'sine', volume: 0.06 })
    tone({ from: 1760, duration: 0.2, type: 'sine', volume: 0.05, delay: 0.1 })
  },
  chirp: () => {
    tone({ from: 920, to: 1380, duration: 0.09, type: 'sine', volume: 0.055 })
    tone({ from: 1180, to: 1560, duration: 0.11, type: 'sine', volume: 0.05, delay: 0.1 })
  },
  thump: () => tone({ from: 95, to: 45, duration: 0.13, type: 'sine', volume: 0.09 }),
  mwah: () => {
    tone({ from: 880, to: 1320, duration: 0.18, type: 'sine', volume: 0.06 })
    tone({ from: 440, to: 660, duration: 0.35, type: 'triangle', volume: 0.04, delay: 0.05 })
  },
  revive: () => {
    tone({ from: 440, to: 880, duration: 0.35, type: 'sine', volume: 0.07 })
    tone({ from: 660, to: 1320, duration: 0.45, type: 'sine', volume: 0.05, delay: 0.1 })
  },
  gift: () => {
    tone({ from: 784, duration: 0.14, type: 'sine', volume: 0.055 })
    tone({ from: 988, duration: 0.16, type: 'sine', volume: 0.05, delay: 0.09 })
    tone({ from: 1318, duration: 0.3, type: 'sine', volume: 0.05, delay: 0.18 })
  },
}

export const mochiAudio = {
  play(name: SoundName, depthMeters = 0) {
    hookGesture()
    if (!unlocked) return
    if (!useGameStore.getState().settings.sound) return
    const c = audioContext()
    if (!c || c.state === 'suspended') return
    RECIPES[name](depthMeters)
  },
}

hookGesture()
