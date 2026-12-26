import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CREATURE_DEFS } from '../game/creatures'
import { POI_DEFS, journalIdForCreature, journalIdForOceanBiome } from '../game/journal'
import { PEARL_IDS, collectedPearlCount } from '../game/pearls'
import { useGameStore } from '../store'
import { useJournalStore } from '../store/useJournalStore'
import { envLive } from './envLive'
import { oceanBiomeAt } from './ocean'
import { live, useIslandStore } from './useIslandStore'

/**
 * Watches Mochi's position (twice a second, never per-frame React state) and
 * records journal discoveries: arriving near a creature's home range counts
 * as meeting it; stepping or diving into a point of interest records that too.
 */
export function JournalProbe() {
  const acc = useRef(0)
  useFrame((_, dt) => {
    acc.current += dt
    if (acc.current < 0.5) return
    acc.current = 0
    const discover = useJournalStore.getState().discover
    // Collection milestones come from the main save, in any mode.
    const save = useGameStore.getState()
    if (save.lifetimeBerries > 0) discover('collect-first-berry')
    if (save.lifetimeBerries >= 10) discover('collect-ten-berries')
    if (save.stars.length >= 6) discover('collect-all-stars')
    const pearls = collectedPearlCount(save.collectedIds)
    if (pearls > 0) discover('collect-first-pearl')
    if (pearls >= PEARL_IDS.length) discover('collect-all-pearls')
    for (const id of PEARL_IDS) {
      if (save.collectedIds.includes(id)) discover(id)
    }
    if (envLive.state.rain > 0.4) discover('weather-first-rain')
    if (envLive.state.weather === 'breeze') discover('weather-breeze')
    if (save.met) discover('mochiko')
    if (useIslandStore.getState().mode !== 'walk') return
    // Greeting Mochiko up close marks her as met and unlocks her journal entry.
    if (!save.met && Math.hypot(live.x - live.hx, live.z - live.hz) < 2.6 && Math.abs(live.y - live.hy) < 3) {
      useGameStore.getState().meetHer()
      discover('mochiko')
    }
    const oceanBiome = oceanBiomeAt(live.x, live.z)
    if (oceanBiome) discover(journalIdForOceanBiome(oceanBiome.id))
    for (const def of CREATURE_DEFS) {
      if (def.depth !== undefined && def.depth > 4 && live.y > -1.0) continue
      if (Math.hypot(live.x - def.home[0], live.z - def.home[1]) < def.range + 4) discover(journalIdForCreature(def.kind))
    }
    for (const poi of POI_DEFS) {
      if (poi.minY !== undefined && live.y < poi.minY) continue
      if (poi.maxY !== undefined && live.y > poi.maxY) continue
      if (Math.hypot(live.x - poi.at[0], live.z - poi.at[1]) < poi.radius) discover(poi.id)
    }
  })
  return null
}
