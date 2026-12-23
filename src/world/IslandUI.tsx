import { useEffect, useRef, useState, type PointerEvent as Press, type ReactNode } from 'react'
import { FaceIcon } from '../components/icons'
import { ZONES, zoneById, type ZoneId } from './layout'
import { drawMap, onMap } from './paint'
import { input, live, useIslandStore } from './useIslandStore'
import { getWorld } from './world'

const COLOURS: Record<ZoneId, string> = {
  garden: '#8CCB74', cottage: '#F08C86', meadow: '#F4A3C0', strawberry: '#E9605F', grove: '#F2A06B', pond: '#6FBFDB', beach: '#E8BE78', stars: '#B79AE6',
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

export function IslandUI({ grown }: { grown: boolean }) {
  const { mode, place, ready, found, moved, visit, walk } = useIslandStore()
  const [mapOpen, setMapOpen] = useState(false)
  const [touch] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const walking = mode === 'walk'
  const rail = useRef<HTMLDivElement>(null)

  useEffect(() => {
    rail.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [place])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && useIslandStore.getState().mode === 'walk' && visit(null)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [visit])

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

      {/* bottom */}
      <div className="absolute inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] sm:inset-x-5 sm:bottom-5">
        {walking ? (
          <div className="flex items-end justify-between gap-3">
            {touch ? (
              <Stick />
            ) : (
              <div className={`panel flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-[14px] transition-opacity duration-700 ${moved ? 'opacity-0' : ''}`}>
                <span className="flex items-center gap-1">
                  {['W', 'A', 'S', 'D'].map((k) => (
                    <Cap key={k}>{k}</Cap>
                  ))}
                  <span className="pl-1.5">Walk</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <Cap>Shift</Cap> Run
                </span>
                <span className="flex items-center gap-1.5">
                  <Cap>Space</Cap> Hop
                </span>
                <span>Drag to look around</span>
              </div>
            )}
            <div className="pointer-events-auto flex flex-col items-end gap-3">
              {touch && (
                <button type="button" onPointerDown={() => (input.hop = true)} className="key size-[72px] rounded-full! font-display text-[17px] font-semibold">
                  Hop
                </button>
              )}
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
    </div>
  )
}
