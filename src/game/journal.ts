/**
 * Discovery journal definitions: creatures met, places found, and quiet
 * points of interest. Pure data — what has been discovered lives in
 * `src/store/useJournalStore.ts`; place discovery reuses the island
 * store's `found` list so the two can never disagree.
 */

import { OCEAN_BIOMES, OCEAN_LANDMARKS, type OceanBiomeId } from '../world/ocean'
import { PEARL_SPOTS } from './pearls'

export interface JournalEntry {
  id: string
  title: string
  blurb: string
}

const OCEAN_BIOME_BLURBS: Record<OceanBiomeId, string> = {
  'sunlit-reef': 'Warm turquoise shallows south of the lagoon, terraced with pastel table corals, giant pearl shells, and darting reef schools.',
  'kelp-forest': 'A hushed emerald forest of swaying kelp fronds, drifting seahorses, and sunken wooden ribs bathed in dappled light.',
  'blue-canyon': 'Dramatic terraced indigo cliffs bridged by a natural stone arch and split by a softly glowing deep canyon rift.',
  'luminous-caverns': 'Vaulted underwater stone arches lit from within by bioluminescent crystal blooms and floating glow-jellies.',
  'forgotten-depths': 'The serene sapphire sanctuary at the edge of the abyss, where ancient carved pillars and star-lit sea gardens rest in calm water.',
}

export const journalIdForOceanBiome = (id: OceanBiomeId) => `ocean-${id}`

export const OCEAN_BIOME_ENTRIES: JournalEntry[] = OCEAN_BIOMES.map((b) => ({
  id: journalIdForOceanBiome(b.id),
  title: b.name,
  blurb: OCEAN_BIOME_BLURBS[b.id],
}))

export const CREATURE_ENTRIES: JournalEntry[] = [
  { id: 'creature-rabbit', title: 'Garden rabbit', blurb: 'Grazes the lawns, naps in the shade, and bounds off if Mochi gets too close. Tap one gently to say hello.' },
  { id: 'creature-bird', title: 'Island bird', blurb: 'Circles high over the meadow and the pond. The quickest way to meet one is to stand still and wait.' },
  { id: 'creature-duck', title: 'Pond duck', blurb: 'Paddles slow rings around the pond, tipping tail-up to dabble below the surface.' },
  { id: 'creature-frog', title: 'Pond frog', blurb: 'Sits very still on the shore and near its mossy nook until a fly passes — then it is gone in a blink.' },
  { id: 'creature-koi', title: 'Pond koi', blurb: 'Warm orange-and-cream fish drifting beneath the lily pads. They scatter softly when Mochi paddles past.' },
  { id: 'creature-lagoon-fish', title: 'Lagoon fish', blurb: 'Bright turquoise-and-gold reef swimmers darting through the swaying kelp and around the sunken rowboat.' },
  { id: 'creature-creek-minnow', title: 'Crystal minnow', blurb: 'Quick silver-aqua darting fish that glint like sunlight along Crystal Creek’s cool bed.' },
  { id: 'creature-deepwater-fish', title: 'Deepwater fish', blurb: 'Quiet sapphire-and-lavender swimmers gliding through Hidden Blue’s moat and mossy underwater arch.' },
  { id: 'creature-sea-turtle', title: 'Lagoon sea turtle', blurb: 'An unhurried emerald-shelled swimmer patrolling the deep lagoon. It never panics — it simply glides alongside Mochi.' },
  { id: 'creature-reef-fish', title: 'Sunlit reef fish', blurb: 'Coral-orange and sunlit-gold schools weaving through the table corals and pearl shells of Sunlit Reef.' },
  { id: 'creature-seahorse', title: 'Kelp seahorse', blurb: 'A shy emerald-and-gold seahorse bobbing upright between the towering swaying stalks of Whispering Kelp Forest.' },
  { id: 'creature-manta-ray', title: 'Blue canyon manta', blurb: 'A broad-winged sapphire manta ray banking smoothly over the kelp canopy and Blue Canyon’s stone bridge.' },
  { id: 'creature-glow-jelly', title: 'Cavern glow-jelly', blurb: 'A pulsing lavender-aqua jellyfish drifting like a tiny floating lantern beneath the vaulted Luminous Caverns.' },
  { id: 'creature-lantern-fish', title: 'Abyssal lantern fish', blurb: 'A velvet-indigo deep swimmer carrying a tiny warm golden brow-light through the canyon rift and Forgotten Depths.' },
  { id: 'creature-dolphin', title: 'Sunlit dolphin', blurb: 'A playful sky-blue dolphin that weaves joyful arcs from the Beach lagoon through Sunlit Coral Reef and chirps when Mochi swims beside it.' },
  { id: 'creature-octopus', title: 'Coral octopus', blurb: 'A cheerful pastel peach-and-lavender octopus bobbing gently among giant shells, coral arches, and luminous grottoes.' },
  { id: 'creature-starlight-whale', title: 'Starlight whale', blurb: 'A gentle giant painted in twilight sapphire and glowing stardust speckles, gliding serenely over the Blue Canyon and Forgotten Depths.' },
  { id: 'mochiko', title: 'Mochiko', blurb: 'A mochi girl who stays soft with kisses and rests near the cottage hearth. When she is warm she follows; when she stiffens she needs a strawberry or a kiss.' },
]

export interface PoiDef extends JournalEntry {
  at: readonly [number, number]
  radius: number
  /** Minimum Mochi height for discoveries that live up high (Starry Island). */
  minY?: number
  /** Maximum Mochi height for underwater discoveries that require diving/swimming below. */
  maxY?: number
}

export const POI_DEFS: PoiDef[] = [
  { id: 'poi-lighthouse', title: 'Lighthouse top', blurb: 'The striped lighthouse watches over the beach. From up here the whole island feels small and friendly.', at: [42, 11.6], radius: 6 },
  { id: 'poi-dock', title: 'End of the dock', blurb: 'The planks run out over the water. A fine place to sit and let the sea lap below.', at: [31.5, 43.5], radius: 5 },
  { id: 'poi-bridge', title: 'Pond bridge', blurb: 'Over the middle of the pond, where the lilies drift past.', at: [27, -9], radius: 4.5, minY: 3 },
  { id: 'poi-cottage-door', title: 'Cottage doorstep', blurb: 'The little cottage on the hill. Its door opens once every keepsake star is found.', at: [0.5, 0.5], radius: 4.5 },
  { id: 'poi-stars', title: 'Starry Island', blurb: 'A floating scrap of night sky, reached by the cloud steps behind the grove.', at: [-37, -51], radius: 9, minY: 12 },
  { id: 'poi-ball-corner', title: 'The hamster ball’s corner', blurb: 'Where the beach ball always washes back up when the tide of play rolls it away.', at: [32.4, 26.4], radius: 4.5 },
  { id: 'poi-gusty-ridge', title: 'The gusty ridge', blurb: 'The highest grass in Whispering Meadow, bending always in the wind off the sea — and the old windmill creaks contentedly whenever the breeze picks up.', at: [-88, 10], radius: 7 },
  { id: 'poi-eldest-cap', title: 'The eldest cap', blurb: 'A mushroom older than the cottage, shading half of Mushroom Forest. Someone tiny lives in its stem — the windows glow at dusk, and the grove beyond shimmers teal.', at: [-96, -42], radius: 7 },
  { id: 'poi-singing-crystals', title: 'Singing crystals', blurb: 'By Crystal Creek, where the shards hum when the wind finds them. Mind the stepping stones — the water is cold.', at: [94, -25], radius: 6 },
  { id: 'poi-quiet-islet', title: 'The quiet islet', blurb: 'A small dry island in Hidden Blue’s lagoon — still, blue, and out of the way, marked by a little stone cairn with a crystal on top.', at: [82, 58], radius: 13.5 },
  { id: 'poi-first-tree', title: 'The first tree', blurb: 'The oldest tree in Ancient Hollow, ringed with standing stones. Mochi knows better than to argue with it — but the swing under its branch is fair game.', at: [-72, -88], radius: 7 },
  { id: 'poi-sunken-rowboat', title: 'Sunken rowboat', blurb: 'An old clay-wood rowboat resting quietly in the deep lagoon basin, watched over by kelp and reef fish.', at: [34.5, 48.5], radius: 5.5, maxY: -0.35 },
  { id: 'poi-pearl-bed', title: 'Lagoon pearl bed', blurb: 'Scalloped giant shells and pastel coral fans tucked along the sheltered sandy shelf of the lagoon.', at: [27.8, 44.2], radius: 4.5, maxY: -0.25 },
  { id: 'poi-frog-hole-nook', title: 'Frog-hole nook', blurb: 'A mossy stone hollow beneath the pond bank where freshwater pebbles and pond frogs keep quiet company.', at: [32.4, -11.4], radius: 4.0, maxY: 2.35 },
  { id: 'poi-crystal-shallows', title: 'Crystal Creek shallows', blurb: 'Glowing aqua crystal clusters lining the cool submerged bed of Crystal Creek.', at: [94.0, -25.5], radius: 4.5, maxY: 2.35 },
  { id: 'poi-hidden-passage', title: 'Hidden Blue passage', blurb: 'A mossy underwater stone archway framing the quiet swim through Hidden Blue’s moat toward the islet.', at: [76.8, 54.4], radius: 4.8, maxY: 2.35 },
  ...OCEAN_LANDMARKS.map((lm) => ({
    id: lm.id,
    title: lm.name,
    blurb:
      {
        'poi-coral-gardens': 'Stepped shelves of rose, peach, and mint table corals glowing beneath sunlit reef waves.',
        'poi-giant-shells': 'An amphitheatre of giant pastel pearl shells resting on the bright sandy terrace of Sunlit Reef.',
        'poi-sunken-timber': 'The weathered ribs of an old wooden sailboat settled peacefully among towering kelp fronds.',
        'poi-kelp-cathedral': 'A quiet ring of tall emerald kelp stalks opening like a cathedral nave beneath the waves.',
        'poi-canyon-bridge': 'A soaring natural limestone arch spanning the twin cliffs of the Blue Canyon.',
        'poi-canyon-rift': 'The deepest glowing fissure of the Blue Canyon, where cool cobalt water meets lantern fish.',
        'poi-luminous-grotto': 'The vaulted heart of the Luminous Caverns, crowned with glowing cyan-lavender crystals.',
        'poi-cavern-tunnel': 'An echoing underwater stone archway welcoming swimmers from the open canyon into the glowing caverns.',
        'poi-ancient-sanctuary': 'A quiet ring of weathered carved pillars and an ancient astrolabe resting in the Forgotten Depths.',
        'poi-secret-abyss-garden': 'A sheltered bioluminescent meadow of star-lit sea lilies tucked beside the abyssal sanctuary.',
      }[lm.id] ?? 'A quiet underwater landmark waiting in the deep ocean.',
    at: lm.at,
    radius: lm.radius,
    maxY: lm.maxY,
  })),
]

export const journalIdForCreature = (kind: string) => `creature-${kind}`

/** Milestones & collectibles recorded automatically from the main save (berries, stars, pearls). */
export const COLLECTIBLE_ENTRIES: JournalEntry[] = [
  { id: 'collect-first-berry', title: 'First strawberry', blurb: 'Picked from the garden beds and carried home in the bag. Mochi approved.' },
  { id: 'collect-ten-berries', title: 'Ten strawberries picked', blurb: 'A proper little harvest. The wardrobe thanks you.' },
  { id: 'collect-all-stars', title: 'Every keepsake star', blurb: 'All six small wonders gathered — and the cottage door stands open.' },
  { id: 'collect-first-pearl', title: 'First underwater pearl', blurb: 'Found glowing softly beneath the water — a small treasure from the living waters.' },
  { id: 'collect-all-pearls', title: 'Every underwater pearl', blurb: 'All ten pearls gathered across the island waters and the five deep ocean biomes.' },
  ...PEARL_SPOTS.map((p) => ({ id: p.id, title: p.title, blurb: p.blurb })),
  { id: 'weather-first-rain', title: 'First spring rain', blurb: 'A soft shower over the island. Mochi shakes the raindrops off and carries on.' },
  { id: 'weather-breeze', title: 'A fresh breeze', blurb: 'The grass leans and the trees sway harder — a windy minute on the island.' },
]

/** How many of `ids` are present in the discovered set. */
export const countDiscovered = (discovered: readonly string[], ids: readonly string[]) =>
  ids.filter((id) => discovered.includes(id)).length
