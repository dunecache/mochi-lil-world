import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { mochiAudio } from '../audio/mochi'
import {
  CARE_REDUCED_DAY_SECONDS,
  allDone,
  shouldRollAtDawn,
  stepCareCounters,
  type CareCounters,
  type CareMomentId,
  type CareTimedId,
} from '../game/care'
import { useGameStore } from '../store'
import { envLive, reducedMotion } from './envLive'
import { fx } from './fx'
import { beginCareCue, clearCareCue, sampleCare } from './careLive'
import { sampleGift } from './giftLive'
import { sampleKiss } from './kissLive'
import { mochiLive } from './mochiLive'
import { live, useIslandStore } from './useIslandStore'
import { HER_REST, HER_REST_RADIUS } from './herRest'

const ZERO_COUNTERS: CareCounters = { carry: 0, stroll: 0, cozy: 0 }

/** Runs Mochiko's daily-care timers, dawn rollover, and queued happy beat. */
export default function CareDirector() {
  const state = useRef({
    counters: ZERO_COUNTERS,
    prevX: live.x,
    prevZ: live.z,
    prevDayT: envLive.state.dayT,
    reducedClock: 0,
    seenDone: [] as CareMomentId[],
    pending: null as { id: CareMomentId; full: boolean } | null,
  })

  useEffect(() => {
    const s = state.current
    useGameStore.getState().openCareDay()
    s.seenDone = [...useGameStore.getState().careDone]
    s.prevDayT = envLive.state.dayT
    s.prevX = live.x
    s.prevZ = live.z
    s.reducedClock = 0
    s.pending = null
    return () => clearCareCue()
  }, [])

  useFrame((_, rawDelta) => {
    const dt = Math.min(Math.max(rawDelta, 0), 0.1)
    const now = performance.now()
    const s = state.current
    const calm = reducedMotion()
    const island = useIslandStore.getState()
    const paused = island.paused || island.mode !== 'walk'
    const store = useGameStore.getState()
    const carry = store.carry

    const dayT = envLive.state.dayT
    let rolled = false
    if (calm) {
      if (!paused) s.reducedClock += dt
      if (s.reducedClock >= CARE_REDUCED_DAY_SECONDS) {
        s.reducedClock = 0
        rolled = true
      }
    } else if (shouldRollAtDawn(s.prevDayT, dayT)) {
      rolled = true
    }
    s.prevDayT = dayT
    if (rolled) {
      useGameStore.getState().rollCareDay()
      s.counters = ZERO_COUNTERS
      s.seenDone = []
      s.pending = null
    }

    const current = useGameStore.getState()
    const active: CareTimedId[] = []
    for (const id of current.careMoments) {
      if ((id === 'carry' || id === 'stroll' || id === 'cozy') && !current.careDone.includes(id)) {
        active.push(id)
      }
    }
    const nearRest = Math.hypot(live.hx - HER_REST[0], live.hz - HER_REST[2]) < HER_REST_RADIUS
    const nearCottage = Math.abs(live.x) < 3 && Math.abs(live.z + 5) < 3
    const herResting = !carry && nearRest && nearCottage
    const following = !carry && !herResting && mochiLive.aquatic === 'Grounded'
    const distance = Math.hypot(live.x - s.prevX, live.z - s.prevZ)
    s.prevX = live.x
    s.prevZ = live.z

    const tick = stepCareCounters(s.counters, {
      dt,
      paused,
      carry,
      following,
      distance,
      herResting,
      distanceToHer: Math.hypot(live.x - live.hx, live.z - live.hz),
      active,
    })
    s.counters = tick.counters

    const newly: CareMomentId[] = []
    for (const id of tick.completed) {
      if (useGameStore.getState().noteCareMoment(id)) newly.push(id)
    }
    const done = useGameStore.getState().careDone
    for (const id of done) {
      if (!s.seenDone.includes(id) && !newly.includes(id)) {
        s.seenDone.push(id)
        newly.push(id)
      }
    }
    for (const id of newly) if (!s.seenDone.includes(id)) s.seenDone.push(id)
    if (done.length === 0 && s.seenDone.length > 0) s.seenDone = []

    const isBusy = () => {
      const kiss = sampleKiss(now)
      if (kiss && !kiss.frame.done) return true
      const gift = sampleGift(now)
      if (gift && !gift.frame.done) return true
      const care = sampleCare(now)
      if (care && !care.frame.done) return true
      return false
    }

    const fire = (id: CareMomentId, full: boolean) => {
      beginCareCue({ now: performance.now(), calm, moment: id })
      mochiAudio.play('chirp')
      const x = live.hx
      const y = live.hy + 0.62
      const z = live.hz
      fx.emit({ kind: 'heart', x, y, z, count: calm ? 2 : 4, power: 0.9 })
      fx.emit({ kind: 'sparkle', x, y: y - 0.1, z, count: calm ? 1 : 4, power: 0.8 })
      if (full) {
        fx.emit({ kind: 'heart', x, y: y + 0.12, z, count: calm ? 3 : 7, power: 1 })
        fx.emit({ kind: 'sparkle', x, y: y + 0.1, z, count: calm ? 2 : 6, power: 0.85 })
      }
    }

    const full = allDone(useGameStore.getState())
    for (const id of newly) {
      if (!s.pending && !isBusy()) fire(id, full)
      else if (!s.pending) s.pending = { id, full }
      else if (full) s.pending.full = true
    }
    if (s.pending && !isBusy()) {
      fire(s.pending.id, s.pending.full)
      s.pending = null
    }
  })

  return null
}
