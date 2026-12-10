import { Color } from 'three'

/**
 * Mutable, per-frame state shared between 3D components.
 * Kept outside React so animation never triggers re-renders.
 */
export const anim = {
  /** 0 = flat daytime map look, 1 = full concert night */
  night: 0,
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

export const MAP_BG = new Color('#eef0f4')
export const NIGHT_BG = new Color('#07050c')
