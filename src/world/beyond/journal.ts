/**
 * A discovery journal, not a checklist. Mochi simply records the places, creatures and
 * curious things he happens upon. Not everything needs a reward.
 */

export type DiscoveryKind = 'place' | 'creature' | 'curio'

export interface Discovery {
  kind: DiscoveryKind
  id: string
  name: string
  note: string
  at: [number, number, number]
  seenAt: number
}

export type JournalInput = Omit<Discovery, 'seenAt'>

export interface Journal {
  entries: Record<string, Discovery>
}

export function createJournal(): Journal {
  return { entries: {} }
}

/** Idempotent: recording the same id twice keeps the first sighting. */
export function record(j: Journal, input: JournalInput, now: number = Date.now()): Journal {
  if (j.entries[input.id]) return j
  return { entries: { ...j.entries, [input.id]: { ...input, seenAt: now } } }
}

export function count(j: Journal, kind?: DiscoveryKind): number {
  const vals = Object.values(j.entries)
  return kind ? vals.filter((d) => d.kind === kind).length : vals.length
}

export function list(j: Journal, kind?: DiscoveryKind): Discovery[] {
  const vals = Object.values(j.entries).sort((a, b) => a.seenAt - b.seenAt)
  return kind ? vals.filter((d) => d.kind === kind) : vals
}

export function serialize(j: Journal): string {
  return JSON.stringify(j)
}

export function deserialize(raw: string | null | undefined): Journal {
  if (!raw) return createJournal()
  try {
    const parsed = JSON.parse(raw) as unknown
    if (
      parsed &&
      typeof parsed === 'object' &&
      'entries' in parsed &&
      (parsed as Journal).entries &&
      typeof (parsed as Journal).entries === 'object'
    ) {
      return { entries: (parsed as Journal).entries }
    }
  } catch {
    /* ignore corrupt saves */
  }
  return createJournal()
}
