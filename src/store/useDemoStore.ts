import { create } from 'zustand'
import { STAGE_PARTS, type PartId } from '../data/palette'
import { VIEWS, type ViewName } from '../data/views'

export type Expression = 'Neutral' | 'Happy' | 'Blink' | 'Excited' | 'Sleepy' | 'Surprised'
export type RenderMode = 'shaded' | 'flat' | 'wire'
export type Accessory = 'None' | 'FlowerCrown' | 'Glasses' | 'WizardHat'
export type Stage = 'studio' | 'meadow'

interface DemoState {
  expression: Expression
  /** Bumped on every trigger so the same expression can replay its reaction. */
  expressionTick: number
  view: ViewName | null
  viewTick: number
  overlay: boolean
  overlayOpacity: number
  ortho: boolean
  renderMode: RenderMode
  accessory: Accessory
  stage: Stage
  pinnedPart: PartId | null
  hoveredPart: PartId | null

  toggleExpression: (e: Expression) => void
  setView: (v: ViewName) => void
  releaseView: () => void
  toggleOverlay: () => void
  setOverlayOpacity: (v: number) => void
  toggleOrtho: () => void
  toggleRenderMode: (m: Exclude<RenderMode, 'shaded'>) => void
  setAccessory: (a: Accessory) => void
  setStage: (s: Stage) => void
  togglePart: (p: PartId) => void
  hoverPart: (p: PartId | null) => void
}

const isStagePart = (p: PartId | null) => p !== null && STAGE_PARTS.includes(p)

export const useDemoStore = create<DemoState>((set) => ({
  expression: 'Neutral',
  expressionTick: 0,
  view: '3/4',
  viewTick: 0,
  overlay: false,
  overlayOpacity: 0.5,
  ortho: false,
  renderMode: 'shaded',
  accessory: 'None',
  stage: 'studio',
  pinnedPart: null,
  hoveredPart: null,

  // Pressing the active expression again returns to the neutral face.
  toggleExpression: (e) =>
    set((s) => ({ expression: s.expression === e ? 'Neutral' : e, expressionTick: s.expressionTick + 1 })),
  setView: (view) => set((s) => ({ view, viewTick: s.viewTick + 1 })),
  releaseView: () => set({ view: null }),
  // The overlay only lines up from a sheet angle, so snap to one if the user has orbited away.
  toggleOverlay: () =>
    set((s) => ({
      overlay: !s.overlay,
      view: s.overlay ? s.view : (s.view ?? 'Front'),
      viewTick: s.viewTick + (s.overlay ? 0 : 1),
    })),
  setOverlayOpacity: (overlayOpacity) => set({ overlayOpacity }),
  toggleOrtho: () => set((s) => ({ ortho: !s.ortho })),
  toggleRenderMode: (m) => set((s) => ({ renderMode: s.renderMode === m ? 'shaded' : m })),
  setAccessory: (accessory) => set({ accessory }),
  setStage: (stage) =>
    set((s) => ({ stage, pinnedPart: stage === 'studio' && isStagePart(s.pinnedPart) ? null : s.pinnedPart })),
  togglePart: (p) =>
    set((s) => {
      const pinnedPart = s.pinnedPart === p ? null : p
      return { pinnedPart, hoveredPart: null, stage: isStagePart(pinnedPart) ? 'meadow' : s.stage }
    }),
  hoverPart: (hoveredPart) => set({ hoveredPart }),
}))

/** Hover previews a part; a pinned part wins otherwise. Stage swatches only preview when the meadow is up. */
export const selectFocus = (s: DemoState): PartId | null =>
  s.hoveredPart && (!isStagePart(s.hoveredPart) || s.stage === 'meadow') ? s.hoveredPart : s.pinnedPart

/** Camera azimuth, published every frame without going through React. */
export const liveCamera = {
  azimuth: VIEWS['3/4'].azimuth,
  listeners: new Set<(azimuth: number) => void>(),
  publish(azimuth: number) {
    if (Math.abs(azimuth - this.azimuth) < 1e-4) return
    this.azimuth = azimuth
    this.listeners.forEach((fn) => fn(azimuth))
  },
}

if (import.meta.env.DEV) Object.assign(window, { __demo: useDemoStore })
