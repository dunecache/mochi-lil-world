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

const RECIPES: Record<SoundName, () => void> = {
  footstep: () => tone({ from: 150, to: 95, duration: 0.045, type: 'triangle', volume: 0.035 }),
  boing: () => tone({ from: 330, to: 170, duration: 0.16, type: 'triangle', volume: 0.07 }),
  munch: () => tone({ from: 190, to: 105, duration: 0.09, type: 'square', volume: 0.035 }),
  pickup: () => {
    tone({ from: 880, duration: 0.08, type: 'sine', volume: 0.06 })
    tone({ from: 1320, duration: 0.12, type: 'sine', volume: 0.06, delay: 0.07 })
  },
  splash: () => tone({ from: 360, to: 1100, duration: 0.18, type: 'sine', volume: 0.05 }),
  dive: () => {
    tone({ from: 310, to: 135, duration: 0.22, type: 'sine', volume: 0.055 })
    tone({ from: 480, to: 260, duration: 0.14, type: 'sine', volume: 0.03, delay: 0.06 })
  },
  bubble: () => tone({ from: 380, to: 680, duration: 0.085, type: 'sine', volume: 0.028 }),
  star: () => {
    tone({ from: 1320, duration: 0.12, type: 'sine', volume: 0.06 })
    tone({ from: 1760, duration: 0.2, type: 'sine', volume: 0.05, delay: 0.1 })
  },
  chirp: () => {
    tone({ from: 920, to: 1380, duration: 0.09, type: 'sine', volume: 0.055 })
    tone({ from: 1180, to: 1560, duration: 0.11, type: 'sine', volume: 0.05, delay: 0.1 })
  },
  thump: () => tone({ from: 95, to: 45, duration: 0.13, type: 'sine', volume: 0.09 }),
}

export const mochiAudio = {
  play(name: SoundName) {
    hookGesture()
    if (!unlocked) return
    if (!useGameStore.getState().settings.sound) return
    const c = audioContext()
    if (!c || c.state === 'suspended') return
    RECIPES[name]()
  },
}

hookGesture()
