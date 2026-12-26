import { useEffect, useRef, useState, type PointerEvent as Press, type ReactNode } from 'react'
import { mochiAudio } from '../audio/mochi'
import { FaceIcon } from '../components/icons'
import { isInWater, isSubmerged } from '../game/aquatic'
import { ACCESSORY_ORDER, UNLOCK_THRESHOLDS, type AccessoryId } from '../game/progression'
import {
  STAR_BOOK_ENTRIES,
  STAR_BY_ID,
  STAR_DEFS,
  idleHintDue,
  nextStarDef,
  starCount,
  warmthFor,
  type StarId,
} from '../game/stars'
import { useGameStore } from '../store'
import { ZONES, zoneById, type ZoneId } from './layout'
import { drawMap, onMap } from './paint'
import { spotForDeed } from './starSpots'
import { COLLECTIBLE_ENTRIES, CREATURE_ENTRIES, OCEAN_BIOME_ENTRIES, POI_DEFS, countDiscovered } from '../game/journal'
import { useJournalStore } from '../store/useJournalStore'
import { useQualityStore, type QualityMode } from '../quality/store'
import { DEPTH_LAYERS } from './depth'
import { islandBearingFrom } from './navigation'
import { oceanBiomeById } from './ocean'
import { triggerKiss } from './kissAction'
import { giveFlowerToHer } from './giftAction'
import { shareBerryWithHer } from './careAction'
import { CarePanel } from './CarePanel'
import { CareIcon } from '../components/CareIcon'
import { input, live, useIslandStore } from './useIslandStore'
import { getWorld } from './world'

const COLOURS: Record<ZoneId, string> = {
  garden: '#8CCB74', cottage: '#F08C86', meadow: '#F4A3C0', strawberry: '#E9605F', grove: '#F2A06B', pond: '#6FBFDB', beach: '#E8BE78', stars: '#B79AE6',
  'whispering-meadow': '#C6D94E', 'mushroom-forest': '#5FA88A', 'crystal-creek': '#6FC3D9', 'hidden-blue': '#5B8FE8', 'ancient-hollow': '#9AA8B8',
}

function safePointerCapture(ev: Press<HTMLElement>) {
  try {
    ev.currentTarget.setPointerCapture(ev.pointerId)
  } catch {
    // Ignore synthetic or already-released pointers on touch/hybrid browsers.
  }
}

function useTouchDevice() {
  const [touch, setTouch] = useState(
    () =>
      window.matchMedia('(pointer: coarse)').matches ||
      (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0),
  )
  useEffect(() => {
    if (touch) return
    const onTouch = () => setTouch(true)
    window.addEventListener('touchstart', onTouch, { passive: true, once: true })
    return () => window.removeEventListener('touchstart', onTouch)
  }, [touch])
  return touch
}

/** One small picture per place, drawn in the same soft shapes as the island. */
function ZoneIcon({ id, className }: { id: ZoneId; className?: string }) {
  const art: Record<ZoneId, ReactNode> = {
    garden: (
      <>
        <rect x="10.600" y="13" width="2.800" height="8" rx="1.200" fill="#A8744B" />
        <circle cx="8" cy="11" r="4.600" fill="#8CCB74" />
        <circle cx="16" cy="11" r="4.600" fill="#7DBE69" />
        <circle cx="12" cy="7.600" r="5" fill="#A5DA88" />
      </>
    ),
    cottage: (
      <>
        <rect x="5" y="10" width="14" height="11" rx="2" fill="#FFEFD6" />
        <path d="M2.600 12.400 11 4.200a1.500 1.500 0 0 1 2 0l8.400 8.200" fill="#F08C86" stroke="#E27C78" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M9.800 21v-4a2.200 2.200 0 0 1 4.400 0v4z" fill="#B9794C" />
      </>
    ),
    meadow: (
      <>
        <path d="M12 12v9" stroke="#7DBE69" strokeWidth="2" strokeLinecap="round" />
        {[0, 72, 144, 216, 288].map((r) => (
          <ellipse key={r} cx="12" cy="5.600" rx="2.900" ry="3.800" fill="#F79BB4" transform={`rotate(${r} 12 10)`} />
        ))}
        <circle cx="12" cy="10" r="2.500" fill="#FFD56E" />
      </>
    ),
    strawberry: (
      <>
        <path d="M12 21.500C7 19 4 14.500 4.600 10.500 5 7.500 8.500 6.800 12 8c3.500-1.200 7-.5 7.400 2.500.6 4-2.400 8.500-7.400 11z" fill="#EC6A66" />
        <path d="M12 8.800 7 9.200l2-3.400L12 3l3 2.800 2 3.400z" fill="#7DBE69" stroke="#7DBE69" strokeWidth="1.200" strokeLinejoin="round" />
        {[[9, 12.500], [14.800, 12.500], [12, 15.500]].map(([x, y]) => (
          <ellipse key={x} cx={x} cy={y} rx=".7" ry="1.100" fill="#FFE3A6" />
        ))}
      </>
    ),
    grove: (
      <>
        <path d="M9.400 12h5.200l.9 7.500a1.800 1.800 0 0 1-1.800 1.900h-3.400a1.800 1.800 0 0 1-1.800-1.900z" fill="#FFF0D9" />
        <path d="M2.600 12.800C2.600 7 7 3.400 12 3.400s9.400 3.600 9.400 9.400c0 1-4.200 1.600-9.400 1.600s-9.400-.6-9.400-1.600z" fill="#EE7F74" />
        <circle cx="8" cy="9.400" r="1.700" fill="#FFF0D9" />
        <circle cx="13.400" cy="7" r="1.500" fill="#FFF0D9" />
        <circle cx="16.800" cy="11" r="1.400" fill="#FFF0D9" />
      </>
    ),
    pond: (
      <>
        <ellipse cx="12" cy="16.500" rx="10" ry="4.500" fill="#9FD8E8" />
        <path d="M3 15.500c3-7.300 15-7.300 18 0" fill="none" stroke="#C98A58" strokeWidth="2.600" strokeLinecap="round" />
        <path d="M7.500 11.400V7.600M12 10V6.200M16.500 11.400V7.600" stroke="#C98A58" strokeWidth="1.800" strokeLinecap="round" />
        <path d="M6.500 7.800c3.500-2.600 7.500-2.600 11 0" fill="none" stroke="#DFA673" strokeWidth="1.800" strokeLinecap="round" />
      </>
    ),
    beach: (
      <>
        <path d="M9 8h6l1.600 13H7.400z" fill="#FFF4E0" />
        <path d="M8.600 11.300h6.800l.4 3.200H8.200zM7.800 17.800h8.400l.4 3.200H7.400z" fill="#F08C86" />
        <rect x="8.800" y="4.800" width="6.400" height="3.800" rx="1" fill="#FFD56E" />
        <path d="M8 5.200c.4-2.200 2-3.200 4-3.200s3.600 1 4 3.200z" fill="#F08C86" />
      </>
    ),
    stars: <path d="M12 3.200l2.600 5.300 5.800.8-4.200 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.200-4.100 5.800-.8z" fill="#FFD56E" stroke="#C9AEF0" strokeWidth="1.800" strokeLinejoin="round" />,
    'whispering-meadow': (
      <>
        <path d="M6 20c1-6 3-10 6-13M11 20c.5-7 2-12 5-15M16 20c0-5 1.5-9 4-11" fill="none" stroke="#7DBE69" strokeWidth="2" strokeLinecap="round" />
        <path d="M3 8.5c3-2 6-2 9 0M12 5c3-2 6-2 9 0" fill="none" stroke="#A5DA88" strokeWidth="2" strokeLinecap="round" />
      </>
    ),
    'mushroom-forest': (
      <>
        <path d="M10 12h4l.8 8H9.2z" fill="#FFF0D9" />
        <path d="M3 12.5C3 7 7 3.5 12 3.5s9 3.5 9 9c-3 1.2-6 1.8-9 1.8s-6-.6-9-1.8z" fill="#5FA88A" />
        <circle cx="8.5" cy="8" r="1.5" fill="#DFF3E4" />
        <circle cx="15" cy="9.5" r="1.1" fill="#DFF3E4" />
      </>
    ),
    'crystal-creek': (
      <>
        <path d="M12 3l4 6-4 12L8 9z" fill="#8FD8EF" stroke="#4FA8C9" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M8 9h8M12 3v18" stroke="#4FA8C9" strokeWidth="1.2" />
        <path d="M3 20c3-2 6-2 9 0M12 20c3-2 6-2 9 0" fill="none" stroke="#6FBFDB" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
    'hidden-blue': (
      <>
        <ellipse cx="12" cy="14" rx="10" ry="6" fill="#5B8FE8" />
        <ellipse cx="12" cy="13" rx="10" ry="5" fill="#8FB8F0" />
        <path d="M8.5 11.5c2-3.5 5-3.5 7 0-2 1-5 1-7 0z" fill="#F9C6D3" />
        <path d="M5 17.5c3-1.6 6-1.6 9 0M13 18.5c2.5-1.2 5-1.2 8 0" fill="none" stroke="#DFF2FF" strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
    'ancient-hollow': (
      <>
        <circle cx="12" cy="12" r="8.5" fill="#E9DFC8" />
        <circle cx="12" cy="12" r="5.5" fill="none" stroke="#A98A5F" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="2.6" fill="none" stroke="#A98A5F" strokeWidth="1.8" />
        <path d="M12 12V4.5M12 12l5 5M12 12l-5 5" stroke="#7A6A4F" strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
  }
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {art[id]}
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Map
// ---------------------------------------------------------------------------
function WorldMap({ className = '' }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const found = useIslandStore((s) => s.found)
  const here = useIslandStore((s) => s.here)
  const visit = useIslandStore((s) => s.visit)

  useEffect(() => {
    if (canvas.current) drawMap(getWorld().painted.canvas, canvas.current)
    const move = () => {
      const [x, y] = onMap(live.x, live.z)
      if (!pin.current) return
      pin.current.style.left = `${x}%`
      pin.current.style.top = `${y}%`
      ;(pin.current.firstElementChild as HTMLElement).style.transform = `rotate(${180 - (live.heading * 180) / Math.PI}deg)`
    }
    move()
    live.listeners.add(move)
    return () => {
      live.listeners.delete(move)
    }
  }, [])

  return (
    <div className={`relative aspect-square ${className}`}>
      <canvas ref={canvas} width={480} height={480} className="size-full" aria-hidden="true" />
      {ZONES.map((z) => {
        const [x, y] = onMap(...z.at)
        // The chart covers the island only; biome discs lie beyond it and
        // are tracked in the journal instead of as map pins.
        if (x < 3 || x > 97 || y < 3 || y > 97) return null
        const known = found.includes(z.id)
        return (
          <button
            key={z.id}
            type="button"
            onClick={() => visit(z.id)}
            aria-label={`Look at ${z.name}${known ? ', found' : ''}`}
            className="absolute grid size-8 -translate-1/2 cursor-pointer place-items-center rounded-full"
            style={{ left: `${x}%`, top: `${y}%` }}
          >
            <span
              className="grid size-[22px] place-items-center rounded-full border-2 transition-transform"
              style={{ borderColor: COLOURS[z.id], background: known ? '#FFFAF1' : '#FFFAF1B8', transform: here === z.id ? 'scale(1.18)' : undefined }}
            >
              {known ? <ZoneIcon id={z.id} className="size-4" /> : <span className="size-[7px] rounded-full" style={{ background: COLOURS[z.id] }} />}
            </span>
          </button>
        )
      })}
      <div ref={pin} className="pointer-events-none absolute size-0">
        <div className="absolute -left-3 -top-3 size-6">
          <span className="absolute left-1/2 top-[-5px] -translate-x-1/2 border-x-[5px] border-b-[7px] border-x-transparent border-b-cocoa" />
        </div>
        <FaceIcon mood="Neutral" className="absolute -left-3 -top-2.5 w-6 drop-shadow-[0_0_1.5px_#fffaf1]" />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Thumb stick and hop button for touch
// ---------------------------------------------------------------------------
function Stick() {
  const knob = useRef<HTMLSpanElement>(null)
  const id = useRef<number | null>(null)
  const set = (x: number, y: number) => {
    input.stick.x = x
    input.stick.y = -y
    if (knob.current) knob.current.style.transform = `translate(${x * 34}px, ${y * 34}px)`
  }
  const move = (e: Press<HTMLDivElement>) => {
    if (id.current !== e.pointerId) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left - r.width / 2) / 44
    const y = (e.clientY - r.top - r.height / 2) / 44
    const l = Math.max(Math.hypot(x, y), 1)
    set(x / l, y / l)
  }
  const end = () => {
    id.current = null
    set(0, 0)
  }
  useEffect(() => end, [])
  return (
    <div
      role="application"
      aria-label="Walk: drag to move Mochi"
      onPointerDown={(e) => {
        id.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      className="pointer-events-auto grid size-32 touch-none select-none place-items-center rounded-full border-[1.5px] border-line bg-card/75"
    >
      <span ref={knob} className="grid size-14 place-items-center rounded-full border-2 border-fur-edge bg-fur">
        <FaceIcon mood="Happy" className="w-9" />
      </span>
    </div>
  )
}

const Cap = ({ children }: { children: ReactNode }) => (
  <kbd className="inline-grid h-6 min-w-6 place-items-center rounded-md border-[1.5px] border-line bg-card px-1.5 font-display text-[12px] font-semibold shadow-[0_2px_0_0_var(--color-edge)]">{children}</kbd>
)

/** Name of the place you have just walked into. */
function Arrival() {
  const here = useIslandStore((s) => s.here)
  const count = useIslandStore((s) => s.found.length)
  const mode = useIslandStore((s) => s.mode)
  const [shown, setShown] = useState<ZoneId | null>(null)
  useEffect(() => {
    if (!here || mode !== 'walk') return setShown(null)
    setShown(here)
    const t = setTimeout(() => setShown(null), 3600)
    return () => clearTimeout(t)
  }, [here, mode])
  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-x-0 top-[88px] flex justify-center px-4 lg:top-8">
      {shown && (
        <div key={shown} className="arrive flex items-center gap-3 rounded-full border-[1.5px] border-line bg-card py-2 pl-3 pr-5">
          <ZoneIcon id={shown} className="size-8" />
          <span>
            <span className="block font-display text-[19px] font-semibold leading-tight">{zoneById[shown].name}</span>
            <span className="block text-[13px] leading-tight text-cocoa-soft">{count === ZONES.length ? 'You have found every place' : `${count} of ${ZONES.length} places found`}</span>
          </span>
        </div>
      )}
    </div>
  )
}

const OUTFITS: { id: AccessoryId; name: string; blurb: string }[] = [
  { id: 'flower_crown', name: 'Flower crown', blurb: 'Butterflies drift over and perch on the blossoms.' },
  { id: 'glasses', name: 'Glasses', blurb: 'Hidden sparkles around the island start to shimmer.' },
  { id: 'wizard_hat', name: 'Wizard hat', blurb: 'Magic twinkles follow Mochi and the hamster ball.' },
]

const outfitName = (id: AccessoryId) => OUTFITS.find((o) => o.id === id)?.name ?? 'Outfit'

function BerryIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 21.5C7 19 4 14.5 4.6 10.5 5 7.5 8.5 6.8 12 8c3.5-1.2 7-.5 7.4 2.5.6 4-2.4 8.5-7.4 11z" fill="#EC6A66" />
      <path d="M12 8.8 7 9.2l2-3.4L12 3l3 2.8 2 3.4z" fill="#7DBE69" stroke="#7DBE69" strokeWidth="1.2" strokeLinejoin="round" />
      {[[9, 12.5], [14.8, 12.5], [12, 15.5]].map(([x, y]) => (
        <ellipse key={x} cx={x} cy={y} rx=".7" ry="1.1" fill="#FFE3A6" />
      ))}
    </svg>
  )
}

function FlowerIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 13.5c-.2 3-1.4 5-3.6 6.4" fill="none" stroke="#7DBE69" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 18.8c1.7-.4 3-1.2 3.8-2.2-1.8-.8-3.2-.4-3.8.4z" fill="#8CCB74" />
      {[0, 72, 144, 216, 288].map((r) => (
        <ellipse key={r} cx="12" cy="5.4" rx="2.3" ry="3.4" fill="#F9B6C8" transform={`rotate(${r} 12 9.5)`} />
      ))}
      <circle cx="12" cy="9.5" r="2.4" fill="#FFD978" />
    </svg>
  )
}

function OutfitIcon({ id, className = '' }: { id: AccessoryId; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {id === 'flower_crown' && (
        <>
          <path d="M9 32c6 5 24 5 30 0" fill="none" stroke="#7DBE69" strokeWidth="4.5" strokeLinecap="round" />
          {([[13, 27, '#F9B6C8'], [24, 23, '#FFD978'], [35, 27, '#F9B6C8']] as const).map(([x, y, c]) => (
            <g key={x}>
              {[0, 72, 144, 216, 288].map((r) => (
                <ellipse key={r} cx={x} cy={y - 4.6} rx="2.5" ry="3.5" fill={c} transform={`rotate(${r} ${x} ${y})`} />
              ))}
              <circle cx={x} cy={y} r="1.9" fill="#FFF4E0" />
            </g>
          ))}
        </>
      )}
      {id === 'glasses' && (
        <>
          <circle cx="15" cy="25" r="8.5" fill="#E7F4FA" fillOpacity=".7" stroke="#7C5A4D" strokeWidth="3" />
          <circle cx="33" cy="25" r="8.5" fill="#E7F4FA" fillOpacity=".7" stroke="#7C5A4D" strokeWidth="3" />
          <path d="M23.5 25h1M6.5 23 3 20M41.5 23 45 20" fill="none" stroke="#7C5A4D" strokeWidth="3" strokeLinecap="round" />
          <path d="m12 22 3-2M30 22l3-2" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {id === 'wizard_hat' && (
        <>
          <path d="M24 5 11 33c7 3.5 19 3.5 26 0z" fill="#B79AE6" />
          <path d="M11.5 29c7 3 18 3 25 0l1 4c-7 3.2-20 3.2-27 0z" fill="#9C7FD8" />
          <ellipse cx="24" cy="36" rx="17" ry="4.5" fill="#A98BEA" />
          <path d="m27 16 1.7 3.4 3.8.6-2.7 2.6.6 3.7-3.4-1.8-3.4 1.8.6-3.7-2.7-2.6 3.8-.6z" fill="#FFE08A" />
        </>
      )}
    </svg>
  )
}

function UnlockToast({ onOpen }: { onOpen: () => void }) {
  const id = useIslandStore((s) => s.announcement)
  const dismiss = useIslandStore((s) => s.dismissAnnouncement)
  useEffect(() => {
    if (!id) return
    const t = setTimeout(dismiss, 9000)
    return () => clearTimeout(t)
  }, [id, dismiss])
  if (!id) return null
  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-x-0 top-[154px] flex justify-center px-4 lg:top-24">
      <div className="arrive panel pointer-events-auto flex items-center gap-3 py-2.5 pl-2.5 pr-2.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#FFF1DC]">
          <OutfitIcon id={id} className="size-9" />
        </span>
        <span className="min-w-0">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-cocoa-soft">New outfit unlocked</span>
          <span className="block font-display text-[17px] font-semibold leading-tight">{outfitName(id)}</span>
        </span>
        <button type="button" onClick={onOpen} className="coral-btn ml-1 shrink-0 px-3 py-2 font-display text-[14px] font-semibold">
          Open wardrobe
        </button>
        <button type="button" aria-label="Dismiss" onClick={dismiss} className="grid size-8 shrink-0 place-items-center rounded-full text-cocoa-soft hover:bg-cream">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
    </div>
  )
}

function Wardrobe({ onClose }: { onClose: () => void }) {
  const inventory = useGameStore((s) => s.inventory)
  const lifetimeBerries = useGameStore((s) => s.lifetimeBerries)
  const fedCount = useGameStore((s) => s.fedCount)
  const unlocked = useGameStore((s) => s.unlocked)
  const equipped = useGameStore((s) => s.equipped)
  const toggleEquipped = useGameStore((s) => s.toggleEquipped)
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 grid place-items-end bg-[#4a2a2533] p-3 backdrop-blur-[2px] sm:place-items-center sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wardrobe-title"
        className="panel max-h-[calc(100dvh-24px)] w-full max-w-[720px] overflow-y-auto p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="wardrobe-title" className="font-display text-[24px] font-semibold leading-tight">Mochi’s wardrobe</h2>
            <p className="pt-1 text-[14px] leading-snug text-cocoa-soft">
              Pick strawberries from the garden beds to unlock outfits. Mochi can wear more than one at once.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close wardrobe" className="key grid size-10 shrink-0 place-items-center">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <p className="pt-3 text-[13px] text-cocoa-soft">
          {lifetimeBerries} picked · {fedCount} fed to Mochi · {inventory} in the bag
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {ACCESSORY_ORDER.map((id) => {
            const meta = OUTFITS.find((o) => o.id === id)!
            const ready = unlocked.includes(id)
            const on = equipped.includes(id)
            const need = UNLOCK_THRESHOLDS[id]
            return (
              <div
                key={id}
                className={`flex flex-col rounded-3xl border-[1.5px] p-4 transition-colors ${on ? 'border-[#E27C78] bg-[#FFF4EA]' : 'border-line bg-card'}`}
              >
                <div className={`mx-auto grid size-24 place-items-center rounded-full ${ready ? 'bg-[#FFF1DC]' : 'bg-cream opacity-45 grayscale'}`}>
                  <OutfitIcon id={id} className="size-16" />
                </div>
                <h3 className="pt-3 text-center font-display text-[19px] font-semibold">{meta.name}</h3>
                <p className="min-h-[42px] pt-1 text-center text-[13px] leading-snug text-cocoa-soft">{meta.blurb}</p>
                <div className="mt-auto pt-3">
                  {ready ? (
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleEquipped(id)}
                      className="coral-btn w-full px-4 py-2.5 font-display text-[15px] font-semibold"
                    >
                      {on ? 'Take off' : 'Wear'}
                    </button>
                  ) : (
                    <div className="rounded-2xl border-[1.5px] border-line bg-cream px-3 py-2 text-center text-[13px] font-semibold text-cocoa-soft">
                      {Math.min(lifetimeBerries, need)} / {need} picked to unlock
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}


// ---------------------------------------------------------------------------
// Keepsake stars, card, Star Book, gentle hints and spot action
// ---------------------------------------------------------------------------
const STAR_ZONE: Record<StarId, ZoneId> = {
  garden: 'garden',
  meadow: 'meadow',
  grove: 'grove',
  pond: 'pond',
  beach: 'beach',
  stars: 'stars',
}

function StarIcon({ className = '', filled = true }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2.600l2.900 5.900 6.500.950-4.700 4.580 1.110 6.470L12 17.450 6.190 20.5 7.3 14.03 2.6 9.45l6.5-.95z"
        fill={filled ? '#FFD56E' : '#E7DCCB'}
        stroke={filled ? '#E3A94A' : '#CBBBA4'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {filled && <path d="M12 6.4l1.3 2.7 2.9.4-2.1 2.1.5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2.1 2.9-.4z" fill="#FFF4C8" />}
    </svg>
  )
}

function StarArt({ id, locked = false, className = '' }: { id: StarId; locked?: boolean; className?: string }) {
  return (
    <div className={`relative grid place-items-center overflow-hidden rounded-[28px] ${locked ? 'bg-[#EFE6D8]' : 'bg-gradient-to-br from-[#FFF4D8] via-[#FFE9D6] to-[#E7EFF8]'} ${className}`}>
      {!locked && (
        <>
          <span className="absolute left-3 top-3 size-2 rounded-full bg-white/80" />
          <span className="absolute right-5 top-5 size-1.5 rounded-full bg-white/80" />
          <span className="absolute bottom-4 left-7 size-1.5 rounded-full bg-white/70" />
        </>
      )}
      {locked ? (
        <div className="grid size-[72px] place-items-center rounded-full border-[1.5px] border-dashed border-[#CEBFA9] bg-[#F6EFE3]">
          <StarIcon className="size-11 opacity-45 grayscale" filled={false} />
        </div>
      ) : (
        <>
          <ZoneIcon id={STAR_ZONE[id]} className="w-[62%] drop-shadow-[0_4px_0_rgba(180,140,90,0.12)]" />
          <span className="absolute bottom-2.5 right-2.5 grid size-9 place-items-center rounded-full border-[1.5px] border-[#F1D9A8] bg-card/90">
            <StarIcon className="size-6" />
          </span>
        </>
      )}
    </div>
  )
}

function StarCard({ id, onClose }: { id: StarId; onClose: () => void }) {
  const def = STAR_BY_ID[id]
  const count = useGameStore((s) => starCount(s.stars))
  const openBook = useIslandStore((s) => s.openStarBook)
  const touch = useTouchDevice()
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
  }, [])
  return (
    <div className="pointer-events-auto fixed inset-0 z-40 grid place-items-center bg-[#4a2a2540] p-4 backdrop-blur-[3px]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="star-card-title"
        className="panel star-card w-full max-w-[430px] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-cocoa-soft">Keepsake star {count} of {STAR_DEFS.length}</span>
          <StarIcon className="size-7" />
        </div>
        <StarArt id={id} className="mt-3 aspect-[16/10] w-full" />
        <p className="pt-4 text-[13px] font-semibold uppercase tracking-wide text-[#C27B5E]">{def.place}</p>
        <h2 id="star-card-title" className="font-display text-[27px] font-semibold leading-tight">{def.title}</h2>
        <p className="pt-1.5 text-[15px] leading-snug text-cocoa-soft">{def.caption}</p>
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={openBook}
            className="key px-4 py-2.5 font-display text-[15px] font-semibold"
          >
            Open Star Book
          </button>
          <button ref={close} type="button" onClick={onClose} className="coral-btn px-5 py-2.5 font-display text-[15px] font-semibold">
            Keep it close
          </button>
        </div>
        <p className="pt-3 text-center text-[12px] text-cocoa-soft">{touch ? 'Tap Keep it close when you are ready' : 'Press Enter or Escape to close'}</p>
      </div>
    </div>
  )
}

function StarBook({ onClose }: { onClose: () => void }) {
  const stars = useGameStore((s) => s.stars)
  const count = starCount(stars)
  const warm = warmthFor(stars)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
  }, [])
  return (
    <div className="pointer-events-auto fixed inset-0 z-30 grid place-items-center bg-[#4a2a2533] p-3 backdrop-blur-[2px] sm:p-5" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="star-book-title"
        className="panel max-h-[calc(100dvh-24px)] w-full max-w-[860px] overflow-y-auto p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-cocoa-soft">Keepsake moments</p>
            <h2 id="star-book-title" className="font-display text-[26px] font-semibold leading-tight">Star Book</h2>
            <p className="pt-1 text-[14px] leading-snug text-cocoa-soft">
              Six small wonders from around the island. {count} of {STAR_DEFS.length} gathered{warm.doorUnlocked ? ' — the cottage door is open.' : '.'}
            </p>
          </div>
          <button ref={close} type="button" onClick={onClose} aria-label="Close Star Book" className="key grid size-10 shrink-0 place-items-center">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STAR_BOOK_ENTRIES.map((def, i) => {
            const known = stars.includes(def.id)
            return (
              <article
                key={def.id}
                className={`rounded-3xl border-[1.5px] p-3 ${known ? 'border-line bg-card' : 'border-dashed border-[#D8CBB8] bg-[#FBF5EA]'}`}
              >
                <StarArt id={def.id} locked={!known} className="aspect-[16/10] w-full" />
                {known ? (
                  <>
                    <p className="pt-3 text-[11px] font-semibold uppercase tracking-wide text-[#C27B5E]">{def.place}</p>
                    <h3 className="font-display text-[18px] font-semibold leading-tight">{def.title}</h3>
                    <p className="pt-1 text-[13px] leading-snug text-cocoa-soft">{def.caption}</p>
                  </>
                ) : (
                  <>
                    <p className="pt-3 text-[11px] font-semibold uppercase tracking-wide text-cocoa-soft">Page {i + 1} of {STAR_DEFS.length}</p>
                    <h3 className="font-display text-[18px] font-semibold leading-tight text-cocoa-soft">Still undiscovered</h3>
                    <p className="pt-1 text-[13px] leading-snug text-cocoa-soft">A keepsake star is waiting somewhere quiet on the island.</p>
                  </>
                )}
              </article>
            )
          })}
        </div>
        {warm.doorUnlocked && (
          <p className="mt-4 rounded-2xl border-[1.5px] border-[#F1D9A8] bg-[#FFF6E4] px-4 py-3 text-center font-display text-[16px] font-semibold text-[#8A5B3B]">
            The cottage door is open.
          </p>
        )}
      </div>
    </div>
  )
}

function SpotAction() {
  const [id, setId] = useState<StarId | null>(null)
  const touch = useTouchDevice()
  const mode = useIslandStore((s) => s.mode)
  useEffect(() => {
    let current: StarId | null = null
    const check = () => {
      const spot = useIslandStore.getState().mode === 'walk' ? spotForDeed(live.x, live.z, live.y, useGameStore.getState().stars) : null
      const next = spot?.id ?? null
      if (next !== current) {
        current = next
        setId(next)
      }
    }
    check()
    live.listeners.add(check)
    return () => {
      live.listeners.delete(check)
    }
  }, [mode])
  if (!id || mode !== 'walk') return null
  const def = STAR_BY_ID[id]
  const k = def.deed.kind
  const interactive = k === 'water' || k === 'skip' || k === 'pat' || k === 'light'
  return (
    <div className="panel pointer-events-auto flex items-center gap-2 py-2 pl-3 pr-2">
      <span className="text-[13px] leading-tight">
        <span className="block font-display text-[15px] font-semibold">{def.deed.verb}</span>
        <span className="block text-[12px] text-cocoa-soft">{interactive ? def.deed.note : k === 'stand' ? 'Stand still and let the meadow settle' : 'Hop on the mossy floor'}</span>
      </span>
      {interactive ? (
        <button
          type="button"
          onClick={() => (input.act = true)}
          aria-label={`${def.deed.verb}${touch ? '' : ' (E)'}`}
          className="coral-btn flex shrink-0 items-center gap-1.5 px-4 py-2.5 font-display text-[14px] font-semibold"
        >
          {def.deed.action}
          {!touch && (
            <span className="rounded-md border border-white/40 bg-white/20 px-1.5 font-display text-[12px] font-semibold">E</span>
          )}
        </button>
      ) : k === 'bounce' ? (
        <button type="button" onPointerDown={() => (input.hop = true)} className="key shrink-0 px-4 py-2.5 font-display text-[14px] font-semibold">
          Hop
        </button>
      ) : null}
    </div>
  )
}

function IdleHint() {
  const mode = useIslandStore((s) => s.mode)
  const stars = useGameStore((s) => s.stars)
  const lifetime = useGameStore((s) => s.lifetimeBerries)
  const fed = useGameStore((s) => s.fedCount)
  const found = useIslandStore((s) => s.found)
  const here = useIslandStore((s) => s.here)
  const [hint, setHint] = useState<string | null>(null)
  const since = useRef<number | null>(null)
  const key = `${stars.join(',')}|${lifetime}|${fed}|${found.length}|${here}`
  useEffect(() => {
    since.current = null
    setHint(null)
  }, [key])
  useEffect(() => {
    const tick = () => {
      const st = useIslandStore.getState()
      if (since.current === null) since.current = performance.now()
      if (st.mode !== 'walk' || st.starCard || st.starBookOpen) {
        since.current = performance.now()
        return
      }
      const have = useGameStore.getState().stars
      if (have.length >= STAR_DEFS.length) {
        setHint(null)
        return
      }
      if (idleHintDue((performance.now() - since.current) / 1000)) {
        setHint(nextStarDef(have)?.hint ?? null)
      }
    }
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [mode, key])
  useEffect(() => {
    if (!hint) return
    const t = setTimeout(() => {
      setHint(null)
      since.current = performance.now()
    }, 14000)
    return () => clearTimeout(t)
  }, [hint])
  if (!hint || mode !== 'walk') return null
  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-x-3 bottom-[170px] flex justify-center sm:bottom-[116px]">
      <div className="panel arrive flex max-w-[440px] items-start gap-2.5 px-4 py-2.5">
        <StarIcon className="mt-0.5 size-5 shrink-0" />
        <p className="text-[13.5px] leading-snug">
          <span className="font-display font-semibold">A little hint</span>
          <span className="block text-cocoa-soft">{hint}</span>
        </p>
        <button
          type="button"
          aria-label="Dismiss hint"
          onClick={() => {
            setHint(null)
            since.current = performance.now()
          }}
          className="pointer-events-auto ml-1 grid size-6 shrink-0 place-items-center rounded-full text-cocoa-soft hover:bg-cream"
        >
          <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
    </div>
  )
}

function JournalPanel({ onClose }: { onClose: () => void }) {
  const discovered = useJournalStore((s) => s.discovered)
  const found = useIslandStore((s) => s.found)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
  }, [])
  const total = ZONES.length + OCEAN_BIOME_ENTRIES.length + CREATURE_ENTRIES.length + POI_DEFS.length + COLLECTIBLE_ENTRIES.length
  const known =
    found.length +
    countDiscovered(discovered, [
      ...OCEAN_BIOME_ENTRIES.map((e) => e.id),
      ...CREATURE_ENTRIES.map((e) => e.id),
      ...POI_DEFS.map((e) => e.id),
      ...COLLECTIBLE_ENTRIES.map((e) => e.id),
    ])
  const card = (key: string, title: string, blurb: string, isKnown: boolean) => (
    <article key={key} className={`rounded-3xl border-[1.5px] p-3.5 ${isKnown ? 'border-line bg-card' : 'border-dashed border-[#D8CBB8] bg-[#FBF5EA]'}`}>
      <h3 className="font-display text-[17px] font-semibold leading-tight">{isKnown ? title : 'Not yet discovered'}</h3>
      <p className="pt-1 text-[13px] leading-snug text-cocoa-soft">{isKnown ? blurb : 'Wander a little further — Mochi will spot it eventually.'}</p>
    </article>
  )
  return (
    <div className="pointer-events-auto fixed inset-0 z-30 grid place-items-end bg-[#4a2a2533] p-3 backdrop-blur-[2px] sm:place-items-center sm:p-5" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="journal-title" className="panel max-h-[calc(100dvh-24px)] w-full max-w-[860px] overflow-y-auto p-4 sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-cocoa-soft">Discovery journal</p>
            <h2 id="journal-title" className="font-display text-[26px] font-semibold leading-tight">Mochi’s journal</h2>
            <p className="pt-1 text-[14px] leading-snug text-cocoa-soft">{known} of {total} discovered. No rush — the island keeps its secrets well.</p>
          </div>
          <button ref={close} type="button" onClick={onClose} aria-label="Close journal" className="key grid size-10 shrink-0 place-items-center">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <h3 className="pt-4 font-display text-[18px] font-semibold">Creatures</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {CREATURE_ENTRIES.map((e) => card(e.id, e.title, e.blurb, discovered.includes(e.id)))}
        </div>
        <h3 className="pt-5 font-display text-[18px] font-semibold">Places</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ZONES.map((z) => card(z.id, z.name, 'Found while wandering.', found.includes(z.id)))}
          {OCEAN_BIOME_ENTRIES.map((e) => card(e.id, e.title, e.blurb, discovered.includes(e.id)))}
        </div>
        <h3 className="pt-5 font-display text-[18px] font-semibold">Collected</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {COLLECTIBLE_ENTRIES.map((e) => card(e.id, e.title, e.blurb, discovered.includes(e.id)))}
        </div>
        <h3 className="pt-5 font-display text-[18px] font-semibold">Quiet corners</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {POI_DEFS.map((e) => card(e.id, e.title, e.blurb, discovered.includes(e.id)))}
        </div>
      </div>
    </div>
  )
}

const QUALITY_OPTIONS: { id: QualityMode; name: string; blurb: string }[] = [
  { id: 'auto', name: 'Automatic', blurb: 'Starts from your device’s signals, then adjusts gently to how frames actually run.' },
  { id: 'low', name: 'Low', blurb: 'Smallest render size, no real-time shadows or bloom. Best for older phones.' },
  { id: 'medium', name: 'Medium', blurb: 'Balanced sharpness and effects for most phones and laptops.' },
  { id: 'high', name: 'High', blurb: 'Full resolution, richer shadows and bloom on capable machines.' },
]

function QualityPanel({ onClose }: { onClose: () => void }) {
  const mode = useQualityStore((s) => s.mode)
  const level = useQualityStore((s) => s.level)
  const stats = useQualityStore((s) => s.stats)
  const setMode = useQualityStore((s) => s.setMode)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
  }, [])
  const tris = stats.triangles >= 1000 ? `${(stats.triangles / 1000).toFixed(0)}k` : `${stats.triangles}`
  return (
    <div className="pointer-events-auto fixed inset-0 z-30 grid place-items-end bg-[#4a2a2533] p-3 backdrop-blur-[2px] sm:place-items-center sm:p-5" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="quality-title" className="panel max-h-[calc(100dvh-24px)] w-full max-w-[560px] overflow-y-auto p-4 sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="quality-title" className="font-display text-[24px] font-semibold leading-tight">Graphics quality</h2>
            <p className="pt-1 text-[14px] leading-snug text-cocoa-soft">
              Currently running at <span className="font-semibold capitalize">{level}</span>
              {mode === 'auto' ? ' (automatic)' : ''}. Lower is smoother on small screens; higher is sharper on big ones.
            </p>
          </div>
          <button ref={close} type="button" onClick={onClose} aria-label="Close graphics quality" className="key grid size-10 shrink-0 place-items-center">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Quality level">
          {QUALITY_OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={mode === o.id}
              onClick={() => setMode(o.id)}
              className={`rounded-3xl border-[1.5px] p-3.5 text-left transition-colors ${mode === o.id ? 'border-[#E27C78] bg-[#FFF4EA]' : 'border-line bg-card hover:bg-tail'}`}
            >
              <span className="block font-display text-[16px] font-semibold">{o.name}</span>
              <span className="block pt-0.5 text-[13px] leading-snug text-cocoa-soft">{o.blurb}</span>
            </button>
          ))}
        </div>
        <p className="pt-4 text-[13px] leading-relaxed text-cocoa-soft" aria-live="polite">
          {stats.fps > 0 ? (
            <>
              Running at about {stats.fps} fps ({stats.frameMs} ms/frame) with {stats.drawCalls} draw calls
              and {tris} triangles. {stats.loadedRegions} regions loaded around Mochi.
            </>
          ) : (
            'Performance numbers appear once the island is drawing.'
          )}
        </p>
      </div>
    </div>
  )
}

function OceanCompass() {
  const oceanBiome = useIslandStore((s) => s.oceanBiome)
  const canReturn = useIslandStore((s) => s.canReturnToIsland)
  const arrowRef = useRef<SVGSVGElement>(null)
  const distRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!oceanBiome && !canReturn) return
    const update = () => {
      const b = islandBearingFrom(live.x, live.z, live.camYaw)
      if (arrowRef.current) arrowRef.current.style.transform = `rotate(${b.screenDegrees.toFixed(1)}deg)`
      if (distRef.current) distRef.current.textContent = `${b.distanceMeters} m`
    }
    update()
    live.listeners.add(update)
    return () => {
      live.listeners.delete(update)
    }
  }, [oceanBiome, canReturn])

  if (!oceanBiome && !canReturn) return null
  const biomeName = oceanBiome ? oceanBiomeById[oceanBiome].name : 'Open Sea'
  return (
    <div
      role="status"
      aria-label={`${biomeName}, direction toward Mochi’s Island`}
      className="panel flex items-center gap-2.5 px-3.5 py-1.5 text-[13px] leading-snug text-cocoa"
    >
      <span className="font-display font-semibold">{biomeName}</span>
      <span className="text-cocoa-soft">·</span>
      <span className="flex items-center gap-1 text-cocoa-soft">
        <svg
          ref={arrowRef}
          viewBox="0 0 16 16"
          className="size-3.5 shrink-0 text-[#3F8CA6] transition-transform duration-75"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M8 1.5 13 13l-5-2.6L3 13z" />
        </svg>
        <span>Island</span>
        <span ref={distRef} className="tabular-nums font-medium text-cocoa" />
      </span>
    </div>
  )
}

type Tip = 'move' | 'hop' | 'berries' | null

export function IslandUI({ grown }: { grown: boolean }) {
  const {
    mode,
    place,
    ready,
    found,
    moved,
    hopped,
    here,
    aquatic,
    depthMeters,
    depthZone,
    canReturnToIsland,
    returningToIsland,
    requestReturnToIsland,
    visit,
    walk,
    starCard,
    starBookOpen,
    paused,
    togglePaused,
  } = useIslandStore()
  const swimming = isInWater(aquatic)
  const diving = isSubmerged(aquatic) || aquatic === 'Diving'
  const depthLabel = DEPTH_LAYERS.find((l) => l.id === depthZone)?.label ?? 'Sunlit Shallows'
  const qualityMode = useQualityStore((s) => s.mode)
  const qualityLevel = useQualityStore((s) => s.level)
  const inventory = useGameStore((s) => s.inventory)
  const flowers = useGameStore((s) => s.flowers)
  const lifetimeBerries = useGameStore((s) => s.lifetimeBerries)
  const softness = useGameStore((s) => s.softness)
  const carry = useGameStore((s) => s.carry)
  const careMoments = useGameStore((s) => s.careMoments)
  const careDone = useGameStore((s) => s.careDone)
  const careTotal = careMoments.length
  const careDoneCount = careMoments.filter((id) => careDone.includes(id)).length
  const careFull = careTotal > 0 && careDoneCount === careTotal
  const stars = useGameStore((s) => s.stars)
  const starTotal = starCount(stars)
  const warm = warmthFor(stars)
  const [mapOpen, setMapOpen] = useState(false)
  const [wardrobeOpen, setWardrobeOpen] = useState(false)
  const [qualityOpen, setQualityOpen] = useState(false)
  const [journalOpen, setJournalOpen] = useState(false)
  const [careOpen, setCareOpen] = useState(false)
  const journalDiscovered = useJournalStore((s) => s.discovered)
  const journalKnown =
    found.length +
    countDiscovered(journalDiscovered, [
      ...OCEAN_BIOME_ENTRIES.map((e) => e.id),
      ...CREATURE_ENTRIES.map((e) => e.id),
      ...POI_DEFS.map((e) => e.id),
      ...COLLECTIBLE_ENTRIES.map((e) => e.id),
    ])
  const journalTotal = ZONES.length + OCEAN_BIOME_ENTRIES.length + CREATURE_ENTRIES.length + POI_DEFS.length + COLLECTIBLE_ENTRIES.length
  const touch = useTouchDevice()
  const [tip, setTip] = useState<Tip>(() => (useIslandStore.getState().moved ? null : 'move'))
  const walking = mode === 'walk'
  const rail = useRef<HTMLDivElement>(null)

  // First-run tips advance on what the player has actually done, then step aside.
  useEffect(() => {
    if (tip !== 'move' || !moved) return
    setTip('hop')
  }, [tip, moved])
  useEffect(() => {
    if (tip !== 'hop') return
    if (hopped) {
      setTip('berries')
      return
    }
    const t = setTimeout(() => setTip((cur) => (cur === 'hop' ? 'berries' : cur)), 7000)
    return () => clearTimeout(t)
  }, [tip, hopped])
  useEffect(() => {
    if (tip !== 'berries') return
    if (lifetimeBerries > 0 || here === 'strawberry') {
      setTip(null)
      return
    }
    const t = setTimeout(() => setTip((cur) => (cur === 'berries' ? null : cur)), 30000)
    return () => clearTimeout(t)
  }, [tip, lifetimeBerries, here])

  useEffect(() => {
    if (!starCard) return
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Enter' && e.key !== ' ') return
      if (e.target instanceof HTMLButtonElement && e.key !== 'Escape') return
      e.preventDefault()
      useIslandStore.getState().dismissStarCard()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [starCard])

  useEffect(() => {
    rail.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [place])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      const st = useIslandStore.getState()
      if (e.code === 'KeyP' && !st.starCard && !st.starBookOpen && !wardrobeOpen && !qualityOpen && !journalOpen && !careOpen) {
        st.togglePaused()
        return
      }
      if (e.key !== 'Escape') return
      if (st.starCard) st.dismissStarCard()
      else if (st.starBookOpen) st.closeStarBook()
      else if (wardrobeOpen) setWardrobeOpen(false)
      else if (qualityOpen) setQualityOpen(false)
      else if (journalOpen) setJournalOpen(false)
      else if (careOpen) setCareOpen(false)
      else if (st.paused) st.setPaused(false)
      else if (st.mode === 'walk') visit(null)
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [visit, wardrobeOpen, qualityOpen, journalOpen, careOpen])

  if (!grown || !ready)
    return (
      <div role="status" className="fixed inset-0 grid place-items-center">
        <div className="panel flex items-center gap-4 px-6 py-5">
          <FaceIcon mood="Sleepy" className="w-14" />
          <p className="font-display text-xl font-semibold">Growing the island…</p>
        </div>
      </div>
    )

  return (
    <div className="pointer-events-none fixed inset-0 p-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:p-5">
      {/* top left: title */}
      <header className="pointer-events-auto absolute left-3 top-3 sm:left-5 sm:top-5">
        <div className="panel flex items-center gap-2.5 py-2 pl-2.5 pr-4">
          <FaceIcon mood="Happy" className="w-11 shrink-0" />
          <div>
            <h1 className="font-display text-[19px] font-semibold leading-[1.1] sm:text-[23px]">Mochi’s Little World</h1>
            <a href="#sheet" className="text-[13px] text-cocoa-soft underline decoration-line decoration-2 underline-offset-[3px] hover:decoration-fur-edge">
              Character sheet
            </a>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="panel flex items-center gap-1.5 py-1.5 pl-2.5 pr-3.5" aria-label={`${inventory} strawberries in the bag`}>
            <BerryIcon className="size-6" />
            <span className="font-display text-[17px] font-semibold leading-none">{inventory}</span>
            <span className="text-[13px] leading-none text-cocoa-soft">berries</span>
          </div>
          <div className="panel flex items-center gap-1.5 py-1.5 pl-2.5 pr-3.5" aria-label={`${flowers} wildflowers in the bag`}>
            <FlowerIcon className="size-6" />
            <span className="font-display text-[17px] font-semibold leading-none">{flowers}</span>
            <span className="text-[13px] leading-none text-cocoa-soft">flowers</span>
          </div>
          {/* Mochiko — Softness chip (color-blind-safe via label, not color) */}
          <div className="panel flex items-center gap-1.5 py-1.5 pl-2.5 pr-3.5 text-[13px] font-semibold" aria-label={`Mochiko softness ${softness}`}>
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#FFD6E7] ring-1 ring-[#D68BAA]" aria-hidden="true" />
            <span>Soft {softness}</span>
          </div>
          {/* Mochiko's day chip — opens the gentle care panel */}
          {careTotal > 0 && (
            <button
              type="button"
              onClick={() => setCareOpen(true)}
              aria-label={
                careFull
                  ? `Mochiko's day complete: all ${careTotal} little things done`
                  : `Mochiko's day: ${careDoneCount} of ${careTotal} little things done`
              }
              className={`key flex items-center gap-1.5 px-3 py-2 font-display text-[14px] font-semibold ${careFull ? 'bg-[#FFE4F0] text-[#A84370] hover:bg-[#FFCBE0]' : ''}`}
            >
              <CareIcon id="kiss" className="size-5" />
              <span>Mochiko’s day {careDoneCount}/{careTotal}</span>
              {careFull && <span aria-hidden="true">♥</span>}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              triggerKiss()
            }}
            aria-label="Kiss Mochiko to restore softness"
            className="key flex items-center gap-1.5 px-3 py-2 font-display text-[14px] font-semibold bg-[#FFE4F0] hover:bg-[#FFCBE0] text-[#A84370]"
          >
            <span aria-hidden="true">💋</span> Kiss
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !useGameStore.getState().carry
              useGameStore.getState().carryHer(next)
              mochiAudio.play(next ? 'pickup' : 'thump')
            }}
            aria-pressed={carry}
            aria-label={carry ? 'Put Mochiko down' : 'Carry Mochiko with you'}
            className="key flex items-center gap-1.5 px-3 py-2 font-display text-[14px] font-semibold"
          >
            <span aria-hidden="true">{carry ? '🤲' : '🫶'}</span> {carry ? 'Put down' : 'Carry'}
          </button>
          <button
            type="button"
            onClick={() => useIslandStore.getState().openStarBook()}
            aria-label={`${starTotal} of ${STAR_DEFS.length} keepsake stars, open Star Book`}
            className="key flex items-center gap-1.5 px-3 py-2 font-display text-[14px] font-semibold"
          >
            <StarIcon className="size-5" />
            <span>{starTotal}/{STAR_DEFS.length}</span>
            <span className="hidden sm:inline">stars</span>
          </button>
          <button
            type="button"
            onClick={() => setJournalOpen(true)}
            aria-label={`${journalKnown} of ${journalTotal} journal entries discovered, open journal`}
            className="key flex items-center gap-1.5 px-3 py-2 font-display text-[14px] font-semibold"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 3.5h13.5v17H5z" />
              <path d="M8.5 8h6.5M8.5 12h6.5M8.5 16h4" />
            </svg>
            <span>{journalKnown}/{journalTotal}</span>
            <span className="hidden sm:inline">journal</span>
          </button>
          <button
            type="button"
            onClick={() => setWardrobeOpen(true)}
            className="key flex items-center gap-1.5 px-3 py-2 font-display text-[14px] font-semibold"
          >
            <OutfitIcon id="flower_crown" className="size-5" />
            Wardrobe
          </button>
          <button
            type="button"
            onClick={() => setQualityOpen(true)}
            aria-label={`Graphics quality: ${qualityMode === 'auto' ? `automatic, currently ${qualityLevel}` : qualityMode}. Open graphics settings`}
            className="key flex items-center gap-1.5 px-3 py-2 font-display text-[14px] font-semibold"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2" />
              <circle cx="12" cy="12" r="3.2" />
            </svg>
            <span className="capitalize">{qualityMode === 'auto' ? `Auto · ${qualityLevel}` : qualityMode}</span>
          </button>
          <button
            type="button"
            onClick={togglePaused}
            aria-pressed={paused}
            aria-label={paused ? 'Resume the game' : 'Pause the game (P)'}
            className="key flex items-center gap-1.5 px-3 py-2 font-display text-[14px] font-semibold"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
              {paused ? <path d="M8 5.5v13l11-6.5z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
            </svg>
            {paused ? 'Resume' : 'Pause'}
          </button>
          {warm.doorUnlocked && (
            <div className="panel flex items-center gap-1.5 py-1.5 pl-2.5 pr-3.5 text-[13px] font-semibold text-[#8A5B3B]">
              <span className="size-2 rounded-full bg-[#FFD56E] shadow-[0_0_0_3px_#FFE9B0]" />
              Cottage door open
            </div>
          )}
        </div>
      </header>

      {/* top right: map */}
      <aside className="pointer-events-auto absolute right-3 top-3 flex flex-col items-end gap-2 sm:right-5 sm:top-5">
        <button type="button" aria-expanded={mapOpen} aria-label="Map" onClick={() => setMapOpen(!mapOpen)} className="key grid size-14 place-items-center lg:hidden">
          <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
            <path d="M3 6.500 9 4l6 2.500L21 4v13.500L15 20l-6-2.500L3 20zM9 4v13.500M15 6.500V20" />
          </svg>
        </button>
        <div className={`panel p-2.5 ${mapOpen ? '' : 'max-lg:hidden'}`}>
          <WorldMap className="w-[232px]" />
          <p className="pt-1 text-center text-[13px] text-cocoa-soft">
            {found.length} of {ZONES.length} places found
          </p>
        </div>
      </aside>

      <Arrival />
      <UnlockToast
        onOpen={() => {
          useIslandStore.getState().dismissAnnouncement()
          setWardrobeOpen(true)
        }}
      />

      {/* bottom */}
      <div className="absolute inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] sm:inset-x-5 sm:bottom-5">
        {walking ? (
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col items-start gap-2">
              {swimming && <OceanCompass />}
              {swimming && diving && (
                <div
                  role="status"
                  aria-label={`${depthLabel}, ${depthMeters} metres deep`}
                  className="panel flex items-center gap-2 px-3.5 py-1.5 text-[13px] leading-snug text-cocoa"
                >
                  <span className="size-2.5 rounded-full bg-[#5BBDD4]" />
                  <span className="font-display font-semibold">{depthLabel}</span>
                  <span className="text-cocoa-soft">· {depthMeters} m</span>
                </div>
              )}
              {swimming && !touch && (
                <div role="status" className="panel flex flex-wrap items-center gap-x-2.5 gap-y-1 px-3.5 py-2 text-[13px] leading-snug text-cocoa">
                  {diving ? (
                    <>
                      <span className="flex items-center gap-1.5">
                        <Cap>Space</Cap>
                        <span>Rise</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Cap>C</Cap>
                        <span>Dive deeper</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Cap>Shift</Cap>
                        <span>Glide</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="flex items-center gap-1.5">
                        <Cap>C</Cap>
                        <span>Dive</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Cap>Shift</Cap>
                        <span>Glide</span>
                      </span>
                    </>
                  )}
                </div>
              )}
              {!swimming && tip && (
                <div role="status" className="panel flex max-w-[min(100%,440px)] flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 text-[14px] leading-snug">
                  {tip === 'move' &&
                    (touch ? (
                      <span>Drag the circle to walk Mochi</span>
                    ) : (
                      <>
                        <span className="flex items-center gap-1">
                          {['W', 'A', 'S', 'D'].map((k) => (
                            <Cap key={k}>{k}</Cap>
                          ))}
                          <span className="pl-1.5">Walk</span>
                        </span>
                        <span>Drag to look around</span>
                      </>
                    ))}
                  {tip === 'hop' &&
                    (touch ? (
                      <span>Tap Hop to jump</span>
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <Cap>Space</Cap> Hop
                      </span>
                    ))}
                  {tip === 'berries' && (
                    <>
                      <BerryIcon className="size-5 shrink-0" />
                      <span>Mochi is eyeing the berries — try the Strawberry Garden.</span>
                    </>
                  )}
                </div>
              )}
              {touch && <Stick />}
            </div>
            <div className="pointer-events-auto flex flex-col items-end gap-3">
              <SpotAction />
              {canReturnToIsland && (
                <button
                  type="button"
                  disabled={returningToIsland}
                  onClick={requestReturnToIsland}
                  aria-label={touch ? 'Return to Island' : 'Return to Island (R)'}
                  className="key flex items-center gap-2 whitespace-nowrap px-4 py-2.5 font-display text-[15px] font-semibold [--edge:#5594A8] [--face:#D9F4FA] [--rim:#6EB0C4]"
                >
                  <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                  Return to Island
                  {!touch && (
                    <span className="rounded-md border border-cocoa/25 bg-card/70 px-1.5 font-display text-[12px] font-semibold">R</span>
                  )}
                </button>
              )}
              {flowers > 0 && !swimming && (
                <button
                  type="button"
                  onClick={() => giveFlowerToHer()}
                  aria-label={touch ? 'Give a flower to Mochiko' : 'Give a flower to Mochiko (G)'}
                  className="key flex items-center gap-2 px-4 py-2.5 font-display text-[15px] font-semibold [--edge:#C76B8E] [--face:#FFE4F0] [--rim:#E79AB8]"
                >
                  <FlowerIcon className="size-5" />
                  Give flower
                  {!touch && (
                    <span className="rounded-md border border-cocoa/25 bg-card/70 px-1.5 font-display text-[12px] font-semibold">G</span>
                  )}
                </button>
              )}
              {inventory > 0 && (
                <button
                  type="button"
                  onClick={() => shareBerryWithHer()}
                  aria-label="Share a berry with Mochiko"
                  className="key flex items-center gap-2 px-4 py-2.5 font-display text-[15px] font-semibold [--edge:#C76B8E] [--face:#FFE4F0] [--rim:#E79AB8]"
                >
                  <BerryIcon className="size-5" />
                  Share berry
                </button>
              )}
              {inventory > 0 && (
                <button
                  type="button"
                  onClick={() => (input.feed = true)}
                  className="coral-btn flex items-center gap-2 px-4 py-2.5 font-display text-[15px] font-semibold"
                >
                  <BerryIcon className="size-5" />
                  Feed Mochi
                  {!touch && (
                    <span className="rounded-md border border-white/40 bg-white/20 px-1.5 font-display text-[12px] font-semibold">E</span>
                  )}
                </button>
              )}
              {touch &&
                (swimming ? (
                  <div className="flex items-end gap-2.5">
                    <button
                      key="mobile-glide-btn"
                      type="button"
                      aria-label="Glide boost"
                      onPointerDown={(ev) => {
                        ev.stopPropagation()
                        safePointerCapture(ev)
                        input.glide = true
                        input.boostUntil = Math.max(input.boostUntil, performance.now() + 420)
                      }}
                      onPointerUp={() => {
                        input.glide = false
                      }}
                      onPointerCancel={() => {
                        input.glide = false
                      }}
                      onLostPointerCapture={() => {
                        input.glide = false
                      }}
                      className="key size-[64px] touch-none select-none rounded-full! font-display text-[13px] font-semibold [--edge:#3A8C7D] [--face:#B8F7E6] [--rim:#4CA696]"
                    >
                      ⚡ Glide
                    </button>
                    <div className="flex flex-col items-end gap-2.5">
                      {diving && (
                        <button
                          type="button"
                          aria-label="Rise toward surface"
                          onPointerDown={(ev) => {
                            ev.stopPropagation()
                            safePointerCapture(ev)
                            input.ascend = true
                            input.descend = false
                            input.plungeUntil = 0
                          }}
                          onPointerUp={() => {
                            input.ascend = false
                          }}
                          onPointerCancel={() => {
                            input.ascend = false
                          }}
                          onLostPointerCapture={() => {
                            input.ascend = false
                          }}
                          className="key size-[68px] touch-none select-none rounded-full! font-display text-[14px] font-semibold [--edge:#4E8CA3] [--face:#C8F0FA] [--rim:#5EA0B8]"
                        >
                          ▲ Rise
                        </button>
                      )}
                      {/* Keep one persistent Dive button mounted across Surface -> Diving transitions
                          so mobile pointer capture never cancels when Mochi slips beneath the waves. */}
                      <button
                        key="mobile-dive-btn"
                        type="button"
                        aria-label={diving ? 'Dive deeper' : 'Dive underwater'}
                        onPointerDown={(ev) => {
                          ev.stopPropagation()
                          safePointerCapture(ev)
                          input.descend = true
                          input.ascend = false
                          if (!diving) input.plungeUntil = performance.now() + 520
                        }}
                        onPointerUp={() => {
                          input.descend = false
                        }}
                        onPointerCancel={() => {
                          input.descend = false
                        }}
                        onLostPointerCapture={() => {
                          input.descend = false
                        }}
                        className={
                          diving
                            ? 'key size-[68px] touch-none select-none rounded-full! font-display text-[14px] font-semibold [--edge:#3A6E8C] [--face:#9CD7EB] [--rim:#4A82A0]'
                            : 'key size-[72px] touch-none select-none rounded-full! font-display text-[15px] font-semibold [--edge:#6CAFC4] [--face:#D9F4FA] [--rim:#7BBDD1]'
                        }
                      >
                        {diving ? '▼ Dive' : 'Dive'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onPointerDown={() => (input.hop = true)} className="key size-[72px] rounded-full! font-display text-[17px] font-semibold">
                    Hop
                  </button>
                ))}
              <button type="button" onClick={() => visit(null)} className="key whitespace-nowrap px-4 py-3 font-display text-[16px] font-semibold">
                See the whole island
              </button>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-fit flex-col items-center gap-3 lg:flex-row lg:items-stretch">
            <button
              type="button"
              onClick={walk}
              className="key pointer-events-auto shrink-0 px-5 py-3 font-display text-[18px] font-semibold [--edge:var(--color-fur-edge)] [--face:var(--color-fur)] [--rim:var(--color-fur-edge)] hover:[--face:#f7c78f]!"
            >
              Walk as Mochi
            </button>
            <nav aria-label="Places" className="panel pointer-events-auto max-w-[calc(100vw-24px)] p-1.5">
              <div ref={rail} className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
                {[null, ...ZONES.map((z) => z.id)].map((id) => (
                  <button
                    key={id ?? 'all'}
                    type="button"
                    aria-pressed={place === id}
                    onClick={() => visit(id)}
                    className="flex w-[76px] shrink-0 cursor-pointer flex-col items-center gap-0.5 rounded-2xl px-1 pb-1.5 pt-1 text-center text-[12px] font-medium leading-[1.15] transition-colors hover:bg-tail aria-pressed:bg-[#fbdcb2]"
                  >
                    {id ? (
                      <ZoneIcon id={id} className="size-7" />
                    ) : (
                      <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
                        <ellipse cx="12" cy="14" rx="10.500" ry="6.500" fill="#9FD8E8" />
                        <path d="M3.600 13.500C5 8.500 9 6.500 12.500 6.500s7 2.300 7.900 7c-1.700 2.700-5 4-8.400 4s-6.900-1.500-8.400-4z" fill="#A5DA88" />
                        <path d="M14 17.300c2.900-.4 5.200-1.700 6.400-3.800-.3-1.500-.9-2.700-1.700-3.700-2.500 1-4.600 3.800-4.700 7.500z" fill="#F3DDB4" />
                      </svg>
                    )}
                    {id ? zoneById[id].name.replace(' and ', ' & ') : 'Whole island'}
                  </button>
                ))}
              </div>
            </nav>
          </div>
        )}
      </div>
      <IdleHint />
      {returningToIsland && (
        <div
          aria-live="polite"
          role="status"
          className="pointer-events-none fixed inset-0 z-30 grid place-items-center bg-[#D8F3F8]/80 backdrop-blur-[4px] transition-opacity duration-300"
        >
          <div className="panel flex items-center gap-3 px-5 py-3.5">
            <FaceIcon mood="Happy" className="w-10" />
            <span className="font-display text-[17px] font-semibold">Returning to Mochi’s Island…</span>
          </div>
        </div>
      )}
      {paused && (
        <div className="pointer-events-auto fixed inset-0 z-20 grid place-items-center bg-[#4a2a2522] p-4">
          <div className="panel p-6 text-center" role="status">
            <FaceIcon mood="Sleepy" className="mx-auto w-14" />
            <h2 className="pt-2 font-display text-xl font-semibold">Paused</h2>
            <p className="pt-1 text-[14px] text-cocoa-soft">Mochi is waiting right where you left him.</p>
            <button type="button" onClick={() => useIslandStore.getState().setPaused(false)} className="key mt-4 px-5 py-2.5 font-display text-[16px] font-semibold">
              Keep exploring
            </button>
          </div>
        </div>
      )}
      {journalOpen && <JournalPanel onClose={() => setJournalOpen(false)} />}
      {careOpen && <CarePanel onClose={() => setCareOpen(false)} />}
      {qualityOpen && <QualityPanel onClose={() => setQualityOpen(false)} />}
      {wardrobeOpen && <Wardrobe onClose={() => setWardrobeOpen(false)} />}
      {starBookOpen && <StarBook onClose={() => useIslandStore.getState().closeStarBook()} />}
      {starCard && <StarCard id={starCard} onClose={() => useIslandStore.getState().dismissStarCard()} />}
    </div>
  )
}
