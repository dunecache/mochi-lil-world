export type ViewName = 'Front' | '3/4' | 'Side' | 'Back'

const deg = Math.PI / 180

/** Camera angles matched to the sheet. Azimuth 0 looks Mochi in the face, +90 deg is the profile. */
export const VIEWS: Record<ViewName, { azimuth: number; elevation: number }> = {
  Front: { azimuth: 0, elevation: 2 * deg },
  '3/4': { azimuth: -26 * deg, elevation: 11 * deg },
  Side: { azimuth: 90 * deg, elevation: 2 * deg },
  Back: { azimuth: 180 * deg, elevation: 2 * deg },
}

export const VIEW_ORDER: ViewName[] = ['Front', '3/4', 'Side', 'Back']

/** Point the camera looks at: half of Mochi's 2.37-unit height, nudged for the ears. */
export const TARGET_Y = 1.17
export const FOV = 28
