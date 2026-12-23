import { describe, expect, it } from 'vitest'
import { createJournal, record, count, list, serialize, deserialize } from '../../../src/world/beyond/journal'

describe('beyond discovery journal', () => {
  it('records and counts discoveries', () => {
    let j = createJournal()
    j = record(j, { kind: 'place', id: 'meadow', name: 'Whispering Meadow', note: 'hi', at: [1, 2, 3] })
    j = record(j, { kind: 'creature', id: 'fish', name: 'Fish', note: 'lo', at: [0, 0, 0] })
    expect(count(j)).toBe(2)
    expect(count(j, 'place')).toBe(1)
  })

  it('is idempotent by id (keeps first sighting)', () => {
    let j = createJournal()
    j = record(j, { kind: 'place', id: 'x', name: 'First', note: 'a', at: [0, 0, 0] })
    j = record(j, { kind: 'place', id: 'x', name: 'Second', note: 'b', at: [0, 0, 0] })
    expect(count(j)).toBe(1)
    expect(list(j)[0].name).toBe('First')
  })

  it('survives serialize/deserialize round-trip', () => {
    let j = createJournal()
    j = record(j, { kind: 'curio', id: 'cup', name: 'Teacup', note: 'found', at: [1, 2, 3] })
    const back = deserialize(serialize(j))
    expect(count(back)).toBe(1)
    expect(list(back)[0].id).toBe('cup')
  })

  it('tolerates corrupt saves', () => {
    expect(count(deserialize('not json'))).toBe(0)
    expect(count(deserialize(undefined))).toBe(0)
  })
})
