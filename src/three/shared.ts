import { Color } from 'three'

/**
 * Mutable, per-frame state shared between 3D components.
 * Kept outside React so animation never triggers re-renders.
 */
export const anim = {
  /** 0 = daylight, 1 = concert night (the whole app now runs at night) */
  night: 1,
  /** 1 = bird's-eye map view, 0 = zoomed into a section/seat. Eased, never jumps. */
  map: 1,
  time: 0,
  /** current show colour, cycles through the palette */
  color: new Color('#a64dff'),
  /** secondary colour (the next palette entry) */
  color2: new Color('#ff3ea5'),
}

/** User camera input, written by pointer handlers and read by the camera rig. */
export const controls = {
  yaw: 0,
  pitch: 0,
  zoom: 1,
  mapPanX: 0,
  mapPanZ: 0,
  mapZoom: 1,
}

export const SHOW_PALETTE = ['#a64dff', '#ff3ea5', '#ffb347', '#3d7bff', '#c64dff', '#ff5a7a'].map((c) => new Color(c))

export const MAP_BG = new Color('#0a0b14')
export const NIGHT_BG = new Color('#07050c')

/** Font for 3D labels, bundled with the app so labels never depend on a font CDN. */
export { default as LABEL_FONT } from '../assets/inter-latin-600-normal.woff?url'
