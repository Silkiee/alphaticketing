/**
 * Venue model. Every unit is metres so distances in the 3D view are true to scale.
 *
 * Coordinate system (top-down):
 *   +x = east (away from the stage), -x = west (stage end)
 *   +z = south, -z = north, +y = up
 *
 * The layout is an end-stage concert configuration of a large domed stadium:
 * a horseshoe of three tiers (100s lower, 400s middle, 600s upper) wrapping the
 * field, with the stage at the west end and seated floor blocks (PA / PB) on the field.
 */

export type CategoryId = 'VIP' | 'CAT1' | 'CAT2' | 'CAT3' | 'CAT4' | 'CAT5' | 'CAT6'

export const CATEGORIES: Record<CategoryId, { label: string; price: number; color: string }> = {
  VIP: { label: 'VIP', price: 388, color: '#f45fc8' },
  CAT1: { label: 'CAT 1', price: 328, color: '#e6da4c' },
  CAT2: { label: 'CAT 2', price: 298, color: '#38a8d8' },
  CAT3: { label: 'CAT 3', price: 258, color: '#ef6b6b' },
  CAT4: { label: 'CAT 4', price: 228, color: '#5cc46a' },
  CAT5: { label: 'CAT 5', price: 198, color: '#f0963c' },
  CAT6: { label: 'CAT 6', price: 168, color: '#a993ec' },
}

export const CATEGORY_ORDER: CategoryId[] = ['VIP', 'CAT1', 'CAT2', 'CAT3', 'CAT4', 'CAT5', 'CAT6']

/** Inner ellipse (front edge of the lower tier), semi-axes in metres. */
export const A = 68
export const B = 50
/** The bowl leaves an opening of this half-angle around the stage end (west). */
export const THETA_MAX = Math.PI - 0.6

export const SEAT_WIDTH = 0.55
export const EYE_HEIGHT = 1.2

/** Stage dimensions */
export const STAGE = { x0: -64, x1: -50, z0: -22, z1: 22, h: 1.8 }
export const RUNWAY = { x0: -50, x1: -12, halfWidth: 1.5, h: 1.5 }
export const TBAR = { x0: -12, x1: -8, z0: -10, z1: 10, h: 1.5 }
/** Points used for distance measurements (roughly performer head height). */
export const STAGE_FOCUS: Vec3 = [-52, STAGE.h + 1.6, 0]
export const RUNWAY_END: Vec3 = [-10, TBAR.h + 1.6, 0]
/** Where a seated person naturally looks: centre of the main screen / stage. */
export const LOOK_TARGET: Vec3 = [-56, 8, 0]

export type Vec3 = [number, number, number]

export type TierId = 'floor' | 'lower' | 'middle' | 'upper'

export interface TierSpec {
  id: Exclude<TierId, 'floor'>
  name: string
  prefix: number
  count: number
  off0: number
  rows: number
  rowDepth: number
  h0: number
  rise: number
}

export const TIERS: TierSpec[] = [
  { id: 'lower', name: 'Lower tier', prefix: 100, count: 26, off0: 2, rows: 30, rowDepth: 0.85, h0: 1.5, rise: 0.42 },
  { id: 'middle', name: 'Middle tier', prefix: 400, count: 28, off0: 32, rows: 20, rowDepth: 0.9, h0: 18, rise: 0.55 },
  { id: 'upper', name: 'Upper tier', prefix: 600, count: 32, off0: 54, rows: 26, rowDepth: 0.9, h0: 33, rise: 0.68 },
]

interface BowlGeom {
  kind: 'bowl'
  tier: TierSpec
  thetaA: number
  thetaB: number
}
interface FloorGeom {
  kind: 'floor'
  x0: number
  x1: number
  z0: number
  z1: number
}

export interface Section {
  id: string
  label: string
  tier: TierId
  tierName: string
  category: CategoryId
  /** seats per row, index 0 = row 1 (front row, nearest the stage/field) */
  rowSeats: number[]
  geom: BowlGeom | FloorGeom
  /** label / focus point in the 3D scene */
  center: Vec3
  /** top-down outline [x, z] used by the mini map */
  outline: [number, number][]
  /** true when the section sits in the weather-exposed end zone near the stage */
  exposed: boolean
}

/** Point on the bowl at angle theta and offset (metres outward from the inner ellipse). */
export function bowlPoint(theta: number, off: number): [number, number] {
  return [Math.cos(theta) * (A + off), Math.sin(theta) * (B + off)]
}

function chord(t0: number, t1: number, off: number) {
  const [x0, z0] = bowlPoint(t0, off)
  const [x1, z1] = bowlPoint(t1, off)
  return Math.hypot(x1 - x0, z1 - z0)
}

function bowlCategory(tier: TierSpec['id'], t: number): CategoryId {
  // t: 0 = directly facing the stage (far east end), 1 = right beside the stage
  if (tier === 'lower') return t < 0.55 ? 'CAT1' : t < 0.8 ? 'CAT2' : 'CAT3'
  if (tier === 'middle') return t < 0.6 ? 'CAT2' : t < 0.85 ? 'CAT3' : 'CAT4'
  return t < 0.5 ? 'CAT4' : t < 0.75 ? 'CAT5' : 'CAT6'
}

function buildBowl(): Section[] {
  const out: Section[] = []
  for (const tier of TIERS) {
    const span = (2 * THETA_MAX) / tier.count
    const gap = span * 0.05
    for (let i = 0; i < tier.count; i++) {
      // Number from the south-west end, around through the east, to the north-west end
      const thetaA = THETA_MAX - i * span - gap / 2
      const thetaB = THETA_MAX - (i + 1) * span + gap / 2
      const thetaC = (thetaA + thetaB) / 2
      const rowSeats: number[] = []
      for (let r = 0; r < tier.rows; r++) {
        const off = tier.off0 + (r + 0.5) * tier.rowDepth
        rowSeats.push(Math.max(6, Math.floor(chord(thetaA, thetaB, off) / SEAT_WIDTH)))
      }
      const offEnd = tier.off0 + tier.rows * tier.rowDepth
      const offMid = (tier.off0 + offEnd) / 2
      const [cx, cz] = bowlPoint(thetaC, offMid)
      const outline: [number, number][] = []
      for (let k = 0; k <= 6; k++) outline.push(bowlPoint(thetaA + ((thetaB - thetaA) * k) / 6, tier.off0))
      for (let k = 6; k >= 0; k--) outline.push(bowlPoint(thetaA + ((thetaB - thetaA) * k) / 6, offEnd))
      const t = Math.abs(thetaC) / THETA_MAX
      const label = String(tier.prefix + i + 1)
      out.push({
        id: label,
        label,
        tier: tier.id,
        tierName: tier.name,
        category: bowlCategory(tier.id, t),
        rowSeats,
        geom: { kind: 'bowl', tier, thetaA, thetaB },
        center: [cx, tier.h0 + tier.rows * tier.rise + 0.6, cz],
        outline,
        exposed: tier.id === 'lower' && t > 0.82,
      })
    }
  }
  return out
}

function buildFloor(): Section[] {
  const out: Section[] = []
  const zBands: [number, number][] = [
    [-29, -21], [-19, -12], [-10, -3],
    [3, 10], [12, 19], [21, 29],
  ]
  const blocks: { prefix: 'PA' | 'PB'; x: [number, number]; cats: CategoryId[] }[] = [
    { prefix: 'PA', x: [-46, -30], cats: ['CAT1', 'VIP', 'VIP', 'VIP', 'VIP', 'CAT1'] },
    { prefix: 'PA', x: [-28, -13], cats: ['CAT2', 'VIP', 'VIP', 'VIP', 'VIP', 'CAT2'] },
    { prefix: 'PB', x: [-4, 7], cats: ['CAT2', 'CAT1', 'VIP', 'VIP', 'CAT1', 'CAT2'] },
    { prefix: 'PB', x: [9, 20], cats: ['CAT3', 'CAT1', 'CAT1', 'CAT1', 'CAT1', 'CAT3'] },
  ]
  const counters = { PA: 0, PB: 0 }
  for (const b of blocks) {
    zBands.forEach(([z0, z1], i) => {
      counters[b.prefix]++
      const id = `${b.prefix}${counters[b.prefix]}`
      const [x0, x1] = b.x
      const rows = Math.floor((x1 - x0) / 0.95)
      const seats = Math.floor((z1 - z0) / SEAT_WIDTH)
      out.push({
        id,
        label: id,
        tier: 'floor',
        tierName: 'Floor',
        category: b.cats[i],
        rowSeats: Array.from({ length: rows }, () => seats),
        geom: { kind: 'floor', x0, x1, z0, z1 },
        center: [(x0 + x1) / 2, 0.4, (z0 + z1) / 2],
        outline: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]],
        exposed: false,
      })
    })
  }
  return out
}

export const SECTIONS: Section[] = [...buildFloor(), ...buildBowl()]
export const SECTION_BY_ID: Record<string, Section> = Object.fromEntries(SECTIONS.map((s) => [s.id, s]))

/** World position of a seat (on the seat surface). row and num are 1-based. */
export function seatPosition(section: Section, row: number, num: number): Vec3 {
  const g = section.geom
  const n = section.rowSeats[row - 1]
  if (g.kind === 'floor') {
    const x = g.x0 + (row - 0.5) * 0.95
    const z = g.z0 + ((num - 0.5) / n) * (g.z1 - g.z0)
    return [x, 0.2, z]
  }
  const { tier, thetaA, thetaB } = g
  const off = tier.off0 + (row - 0.5) * tier.rowDepth
  const theta = thetaA + ((num - 0.5) / n) * (thetaB - thetaA)
  const [x, z] = bowlPoint(theta, off)
  return [x, tier.h0 + (row - 0.5) * tier.rise, z]
}

export function seatEye(section: Section, row: number, num: number): Vec3 {
  const p = seatPosition(section, row, num)
  return [p[0], p[1] + EYE_HEIGHT, p[2]]
}

/** Deterministic pseudo-random number in [0,1) from a string — keeps mock availability stable. */
export function hash01(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

export function isTaken(sectionId: string, row: number, num: number) {
  return hash01(`${sectionId}:${row}:${num}`) < 0.28
}

export function sectionSeatCount(s: Section) {
  return s.rowSeats.reduce((a, b) => a + b, 0)
}

/** Default "best available" seat: middle of the section. */
export function defaultSeat(s: Section): { row: number; num: number } {
  const row = Math.max(1, Math.round(s.rowSeats.length / 2))
  const n = s.rowSeats[row - 1]
  const mid = Math.round(n / 2)
  for (let d = 0; d < n; d++) {
    for (const num of [mid + d, mid - d]) {
      if (num >= 1 && num <= n && !isTaken(s.id, row, num)) return { row, num }
    }
  }
  return { row, num: mid }
}
