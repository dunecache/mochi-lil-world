import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CHARACTER_PARTS, PARTS, STAGE_PARTS, type PartId } from '../data/palette'
import { VIEW_ORDER, VIEWS, type ViewName } from '../data/views'
import { liveCamera, useDemoStore, type Accessory, type Expression, type Stage } from '../store/useDemoStore'
import { AccessoryIcon, FaceIcon, ToolIcon } from './icons'

const EXPRESSIONS: Exclude<Expression, 'Neutral'>[] = ['Happy', 'Blink', 'Excited', 'Sleepy', 'Surprised']
const ACCESSORIES: { id: Accessory; label: string }[] = [
  { id: 'None', label: 'No accessory' },
  { id: 'FlowerCrown', label: 'Flower crown' },
  { id: 'Glasses', label: 'Glasses' },
  { id: 'WizardHat', label: 'Wizard hat' },
]

const Heading = ({ children }: { children: ReactNode }) => (
  <h2 className="font-display text-[17px] font-semibold leading-none">{children}</h2>
)

// ---------------------------------------------------------------------------
// Colour swatch inspector
// ---------------------------------------------------------------------------
function Swatch({ id }: { id: PartId }) {
  const { label, hex } = PARTS[id]
  const pinned = useDemoStore((s) => s.pinnedPart === id)
  const togglePart = useDemoStore((s) => s.togglePart)
  const hoverPart = useDemoStore((s) => s.hoverPart)
  return (
    <button
      type="button"
      aria-pressed={pinned}
      onClick={() => togglePart(id)}
      onPointerEnter={(e) => e.pointerType === 'mouse' && hoverPart(id)}
      onPointerLeave={() => hoverPart(null)}
      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-[5px] text-left transition-colors hover:bg-tail aria-pressed:bg-tail aria-pressed:shadow-[inset_0_0_0_1.5px_var(--color-fur-edge)]"
    >
      <span className="size-[22px] shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_rgb(74_42_37/0.14)]" style={{ background: hex }} />
      <span className="flex flex-1 justify-between gap-x-2 max-sm:flex-col max-sm:leading-tight sm:items-center">
        <span className="text-[13px] font-medium">{label}</span>
        <span className="text-[12px] tabular-nums text-cocoa-soft">{hex}</span>
      </span>
    </button>
  )
}

function Palette({ columns = false }: { columns?: boolean }) {
  const grid = columns ? 'grid grid-cols-2 gap-x-2' : 'grid'
  return (
    <>
      <div className={grid}>{CHARACTER_PARTS.map((id) => <Swatch key={id} id={id} />)}</div>
      <div className="mx-2 my-2 border-t-[1.5px] border-line" />
      <div className={grid}>{STAGE_PARTS.map((id) => <Swatch key={id} id={id} />)}</div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Turnaround guide: a plan view with the live camera travelling round it
// ---------------------------------------------------------------------------
const DIAL = { width: 196, height: 196 }
const RING = 56
/** Label positions. 3/4 is fanned out from its true angle so it clears Front. */
const LABEL_AT: Record<ViewName, number> = { ...mapAzimuth(), '3/4': -1.05 }

function mapAzimuth() {
  return Object.fromEntries(VIEW_ORDER.map((v) => [v, VIEWS[v].azimuth])) as Record<ViewName, number>
}

/** Plan view: front (+Z) points down the page, Mochi's left (+X) points right. */
const onRing = (azimuth: number, r = RING) => ({ x: DIAL.width / 2 + Math.sin(azimuth) * r, y: DIAL.height / 2 + Math.cos(azimuth) * r })

function TurnaroundDial() {
  const view = useDemoStore((s) => s.view)
  const setView = useDemoStore((s) => s.setView)
  const marker = useRef<SVGGElement>(null)

  useEffect(() => {
    const place = (azimuth: number) =>
      marker.current?.setAttribute('transform', `rotate(${(-azimuth * 180) / Math.PI} ${DIAL.width / 2} ${DIAL.height / 2})`)
    place(liveCamera.azimuth)
    liveCamera.listeners.add(place)
    return () => void liveCamera.listeners.delete(place)
  }, [])

  const c = DIAL.width / 2
  return (
    <div className="relative mx-auto" style={DIAL}>
      <svg viewBox={`0 0 ${DIAL.width} ${DIAL.height}`} className="absolute inset-0" aria-hidden="true">
        <circle cx={c} cy={c} r={RING} fill="none" stroke="var(--color-line)" strokeWidth="2" strokeDasharray="1 7" strokeLinecap="round" />
        {/* Mochi from above */}
        <circle cx={c} cy={c - 22} r="5" fill="#FFF0D9" stroke="#DFC7A6" />
        <circle cx={c} cy={c} r="22" fill="#F2B878" />
        <circle cx={c - 13} cy={c - 2} r="6.500" fill="#E9A860" />
        <circle cx={c + 13} cy={c - 2} r="6.500" fill="#E9A860" />
        <path d={`M${c - 17} ${c + 14}q17 -9 34 0q-4 12 -17 12t-17 -12z`} fill="#FFF0D9" />
        <circle cx={c} cy={c + 24} r="3" fill="#F58C9C" />
        {/* live camera, drawn at azimuth 0 and rotated into place */}
        <g ref={marker}>
          <path d={`M${c - 15} ${c + 27}L${c} ${c + RING - 9}L${c + 15} ${c + 27}`} fill="#F598A5" opacity="0.28" />
          <path d={`M${c - 6} ${c + RING - 6}h12v8h-12z`} fill="var(--color-cocoa)" stroke="var(--color-card)" strokeWidth="2" strokeLinejoin="round" />
        </g>
      </svg>
      {VIEW_ORDER.map((v) => {
        const p = onRing(LABEL_AT[v], RING + 19)
        return (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className="key absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 text-[12.5px] font-semibold active:-translate-y-[calc(50%-3px)] aria-pressed:-translate-y-[calc(50%-3px)]"
            style={{ left: p.x, top: p.y }}
          >
            {v}
          </button>
        )
      })}
    </div>
  )
}

function ViewButtons() {
  const view = useDemoStore((s) => s.view)
  const setView = useDemoStore((s) => s.setView)
  return (
    <div className="grid grid-cols-4 gap-2">
      {VIEW_ORDER.map((v: ViewName) => (
        <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className="key h-12 text-[15px] font-semibold">
          {v}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Expressions, accessories, stage
// ---------------------------------------------------------------------------
function ExpressionKeys({ compact = false }: { compact?: boolean }) {
  const active = useDemoStore((s) => s.expression)
  const toggle = useDemoStore((s) => s.toggleExpression)
  return (
    <div className={compact ? 'grid grid-cols-5 gap-1.5' : 'flex gap-2.5'} role="group" aria-label="Expressions">
      {EXPRESSIONS.map((e) => (
        <button
          key={e}
          type="button"
          aria-pressed={active === e}
          onClick={() => toggle(e)}
          className={`key flex flex-col items-center gap-1 ${compact ? 'px-0 pb-1.5 pt-2' : 'w-[92px] pb-2 pt-2.5'}`}
        >
          <FaceIcon mood={e} className={compact ? 'h-8' : 'h-10'} />
          <span className={`font-semibold leading-none ${compact ? 'text-[11px]' : 'text-[13px]'}`}>{e}</span>
        </button>
      ))}
    </div>
  )
}

function AccessoryKeys() {
  const active = useDemoStore((s) => s.accessory)
  const set = useDemoStore((s) => s.setAccessory)
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {ACCESSORIES.map(({ id, label }) => (
        <button key={id} type="button" aria-pressed={active === id} aria-label={label} title={label} onClick={() => set(id)} className="key grid h-11 place-items-center">
          <AccessoryIcon kind={id} className="h-7" />
        </button>
      ))}
    </div>
  )
}

function StageKeys() {
  const stage = useDemoStore((s) => s.stage)
  const set = useDemoStore((s) => s.setStage)
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {(['studio', 'meadow'] as Stage[]).map((s) => (
        <button key={s} type="button" aria-pressed={stage === s} onClick={() => set(s)} className="key h-10 text-[13px] font-semibold capitalize">
          {s}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Inspection tools
// ---------------------------------------------------------------------------
function Tools() {
  const { overlay, ortho, renderMode, overlayOpacity } = useDemoStore()
  const s = useDemoStore.getState()
  const tools = [
    { icon: ToolIcon.overlay, label: 'Sheet overlay', on: overlay, act: s.toggleOverlay },
    { icon: ToolIcon.ortho, label: 'Orthographic', on: ortho, act: s.toggleOrtho },
    { icon: ToolIcon.wire, label: 'Wireframe', on: renderMode === 'wire', act: () => s.toggleRenderMode('wire') },
    { icon: ToolIcon.flat, label: 'Flat hex', on: renderMode === 'flat', act: () => s.toggleRenderMode('flat') },
  ]
  return (
    <div className="pointer-events-auto flex flex-col items-end gap-3">
      <div className="flex gap-1.5 lg:gap-2" role="group" aria-label="Inspection tools">
        {tools.map(({ icon, label, on, act }) => (
          <button key={label} type="button" aria-pressed={on} aria-label={label} title={label} onClick={act} className="key flex h-10 items-center gap-1.5 px-2.5 xl:px-3">
            {icon}
            <span className="hidden text-[13px] font-semibold xl:inline">{label}</span>
          </button>
        ))}
      </div>
      {overlay && (
        <label className="panel flex items-center gap-3 px-3.5 py-2 text-[13px] font-medium">
          Sheet
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={overlayOpacity}
            onChange={(e) => s.setOverlayOpacity(+e.target.value)}
            className="slider w-28"
            aria-label="Reference sheet opacity"
          />
          <span className="w-9 text-right tabular-nums">{Math.round(overlayOpacity * 100)}%</span>
        </label>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Small-screen dock
// ---------------------------------------------------------------------------
const TABS = ['Faces', 'Views', 'Extras', 'Colours'] as const

function Dock() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Faces')
  return (
    <div className="panel pointer-events-auto mx-3 mb-[max(12px,env(safe-area-inset-bottom))] p-3 lg:hidden">
      <div role="tablist" aria-label="Controls" className="mb-3 grid grid-cols-4 rounded-xl bg-tail p-1">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className="h-9 cursor-pointer rounded-[9px] text-[13px] font-semibold text-cocoa-soft aria-selected:bg-card aria-selected:text-cocoa aria-selected:shadow-[0_1.5px_0_0_var(--color-edge)]"
          >
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tab} className="max-h-[132px] overflow-y-auto pb-1.5">
        {tab === 'Faces' && <ExpressionKeys compact />}
        {tab === 'Views' && <ViewButtons />}
        {tab === 'Extras' && (
          <div className="grid gap-3">
            <AccessoryKeys />
            <StageKeys />
          </div>
        )}
        {tab === 'Colours' && <Palette columns />}
      </div>
    </div>
  )
}

export function UIOverlay() {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col">
      <header className="flex items-start justify-between gap-3 px-4 pt-4 lg:px-7 lg:pt-6">
        <div>
          <h1 className="font-display text-[34px] font-semibold leading-none lg:text-[46px]">Mochi</h1>
          <p className="mt-1 hidden text-[15px] font-medium sm:block">The little hamster with a big heart ♡</p>
          <a href="#" className="pointer-events-auto mt-1.5 inline-block text-[14px] font-medium text-cocoa-soft underline decoration-line decoration-2 underline-offset-[3px] hover:decoration-fur-edge">
            Visit his little world
          </a>
        </div>
        <Tools />
      </header>

      {/* Desktop: palette left, turnaround and extras right */}
      <aside className="panel pointer-events-auto absolute left-7 top-1/2 hidden w-[222px] -translate-y-1/2 p-3 pb-2.5 pt-4 lg:block">
        <div className="mb-3 px-2">
          <Heading>Color palette</Heading>
        </div>
        <Palette />
      </aside>

      <aside className="pointer-events-auto absolute right-7 top-1/2 hidden w-[222px] -translate-y-1/2 lg:block">
        <div className="panel px-3 pb-3 pt-4">
          <div className="px-1">
            <Heading>Turnaround</Heading>
          </div>
          <TurnaroundDial />
          <div className="mb-2.5 mt-2 px-1">
            <Heading>Accessories</Heading>
          </div>
          <AccessoryKeys />
          <div className="mb-2.5 mt-5 px-1">
            <Heading>Stage</Heading>
          </div>
          <StageKeys />
        </div>
      </aside>

      <div className="mt-auto">
        <div className="pointer-events-auto mx-auto mb-7 hidden w-fit lg:block">
          <ExpressionKeys />
        </div>
        <Dock />
      </div>
    </div>
  )
}
