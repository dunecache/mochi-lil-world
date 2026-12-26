import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from '../../src/store'
import { shareBerryWithHer } from '../../src/world/careAction'

beforeEach(() => {
  useGameStore.getState().reset()
  useGameStore.setState({
    careDay: 1,
    careMoments: ['berry', 'carry', 'kiss'],
    careDone: [],
  })
})

describe('shareBerryWithHer', () => {
  it('refuses with an empty bag and leaves care untouched', () => {
    expect(shareBerryWithHer()).toBe(false)
    expect(useGameStore.getState().careDone).toEqual([])
    expect(useGameStore.getState().inventory).toBe(0)
  })

  it('feeds Mochiko and completes the berry moment', () => {
    useGameStore.setState({ inventory: 1, softness: 60, met: false })
    expect(shareBerryWithHer()).toBe(true)
    const s = useGameStore.getState()
    expect(s.inventory).toBe(0)
    expect(s.fedCount).toBe(1)
    expect(s.softness).toBe(85)
    expect(s.met).toBe(true)
    expect(s.careDone).toEqual(['berry'])
  })
})
