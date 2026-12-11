import * as THREE from 'three'
import { A, B, CATEGORIES, type CategoryId } from '../data/venue'

/**
 * Procedural, photo-style surface textures drawn once on canvases at start-up.
 * Nothing is downloaded, so the map stays fast to load on phones.
 */

/** Seats drawn across one tile of the seat texture (one row deep). */
export const SEATS_PER_TILE = 8
/** Metres covered by one tile of the concrete texture. */
export const CONCRETE_TILE = 6

let maxAniso = 4
export function setMaxAnisotropy(n: number) {
  maxAniso = Math.max(1, Math.min(8, n))
  for (const t of made) {
    t.anisotropy = maxAniso
    t.needsUpdate = true
  }
}

const made: THREE.Texture[] = []

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

function toTexture(c: HTMLCanvasElement, repeat = true) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = maxAniso
  made.push(t)
  return t
}

/** Small deterministic PRNG so textures look the same every load. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Speckle + blotch noise, the cheap trick that makes flat paint read as a real surface. */
function grain(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, seed: number) {
  const r = rng(seed)
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount
    d[i] += n
    d[i + 1] += n
    d[i + 2] += n
  }
  ctx.putImageData(img, 0, 0)
}

function blotches(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, alpha: number, seed: number) {
  const r = rng(seed)
  for (let i = 0; i < count; i++) {
    const x = r() * w
    const y = r() * h
    const rad = (0.04 + r() * 0.12) * Math.max(w, h)
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
    const dark = r() < 0.5
    g.addColorStop(0, dark ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha * 0.7})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    // draw wrapped copies so the tile stays seamless
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      ctx.save()
      ctx.translate(ox, oy)
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
      ctx.restore()
    }
  }
}

/* ---------------- seats ---------------- */

const seatCache = new Map<string, THREE.CanvasTexture>()

/**
 * One row of stadium seats seen from above: concrete tread at the front,
 * then the folded plastic seats with their backrests and the shadow they cast.
 * Canvas top = back of the row (v = 1).
 */
export function seatTexture(color: string): THREE.CanvasTexture {
  const hit = seatCache.get(color)
  if (hit) return hit
  const W = 512
  const H = 128
  const [c, ctx] = canvas(W, H)
  const r = rng(color.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7))

  // concrete tread
  ctx.fillStyle = '#a7a39b'
  ctx.fillRect(0, 0, W, H)
  // riser shadow line at the very front of the row (step edge)
  ctx.fillStyle = 'rgba(0,0,0,0.38)'
  ctx.fillRect(0, H - 7, W, 7)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fillRect(0, H - 9, W, 2)

  const base = new THREE.Color(color)
  const slot = W / SEATS_PER_TILE
  for (let i = 0; i < SEATS_PER_TILE; i++) {
    const x = i * slot + slot * 0.04
    const w = slot * 0.92
    const seat = base.clone().offsetHSL(0, (r() - 0.5) * 0.04, (r() - 0.5) * 0.05)
    const dark = seat.clone().multiplyScalar(0.62)
    const light = seat.clone().lerp(new THREE.Color('#ffffff'), 0.25)
    // soft shadow the seat throws on the tread in front of it
    ctx.fillStyle = 'rgba(0,0,0,0.22)'
    ctx.fillRect(x + 4, H * 0.34, w, H * 0.56)
    // seat pan
    ctx.fillStyle = `#${seat.getHexString()}`
    roundRect(ctx, x, H * 0.28, w, H * 0.52, 6)
    // pan front lip highlight
    ctx.fillStyle = `#${light.getHexString()}`
    ctx.fillRect(x + 3, H * 0.74, w - 6, H * 0.05)
    // backrest (seen nearly edge-on from above): darker band with a bright top edge
    ctx.fillStyle = `#${dark.getHexString()}`
    roundRect(ctx, x, H * 0.08, w, H * 0.24, 5)
    ctx.fillStyle = `#${light.getHexString()}`
    ctx.fillRect(x + 2, H * 0.08, w - 4, H * 0.045)
  }
  // shadow of the row behind falling onto the back of this one
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.12)
  g.addColorStop(0, 'rgba(0,0,0,0.35)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H * 0.12)

  grain(ctx, W, H, 14, 11)
  const t = toTexture(c)
  seatCache.set(color, t)
  return t
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) {
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
  ctx.fill()
}

/** Seat colour as moulded plastic: the ticket colour, toned slightly so it reads as a real material. */
export function categorySeatTexture(cat: CategoryId) {
  const col = new THREE.Color(CATEGORIES[cat].color).offsetHSL(0, -0.04, -0.03)
  return seatTexture(`#${col.getHexString()}`)
}

/** Seats behind the stage that are not on sale (dark grey, like they're masked off). */
export const UNSOLD_SEAT = '#3d4047'

/* ---------------- concrete ---------------- */

let concreteTex: THREE.CanvasTexture | null = null
/** Weathered concrete; faint step lines every ~0.9 m so the aisles read as stairs. */
export function concreteTexture() {
  if (concreteTex) return concreteTex
  const S = 512
  const [c, ctx] = canvas(S, S)
  ctx.fillStyle = '#b3afa7'
  ctx.fillRect(0, 0, S, S)
  blotches(ctx, S, S, 40, 0.08, 3)
  const steps = Math.round(CONCRETE_TILE / 0.9)
  for (let k = 0; k < steps; k++) {
    const y = (k / steps) * S
    ctx.fillStyle = 'rgba(0,0,0,0.22)'
    ctx.fillRect(0, y, S, 3)
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(0, y + 3, S, 2)
  }
  grain(ctx, S, S, 22, 5)
  concreteTex = toTexture(c)
  return concreteTex
}

let facadeTex: THREE.CanvasTexture | null = null
/** Outer wall of the stadium: pale cladding panels with vertical ribs. */
export function facadeTexture() {
  if (facadeTex) return facadeTex
  const W = 256
  const H = 256
  const [c, ctx] = canvas(W, H)
  ctx.fillStyle = '#9e9b94'
  ctx.fillRect(0, 0, W, H)
  blotches(ctx, W, H, 20, 0.06, 9)
  for (let x = 0; x < W; x += 32) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(x, 0, 3, H)
    ctx.fillStyle = 'rgba(255,255,255,0.25)'
    ctx.fillRect(x + 3, 0, 2, H)
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.fillRect(0, H / 2, W, 2)
  grain(ctx, W, H, 12, 13)
  facadeTex = toTexture(c)
  return facadeTex
}

let roofTex: THREE.CanvasTexture | null = null
/** Metal roof sheeting with standing seams (used on the roof edge ring). */
export function roofTexture() {
  if (roofTex) return roofTex
  const W = 256
  const H = 64
  const [c, ctx] = canvas(W, H)
  ctx.fillStyle = '#a8adb4'
  ctx.fillRect(0, 0, W, H)
  for (let x = 0; x < W; x += 16) {
    ctx.fillStyle = x % 64 === 0 ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.16)'
    ctx.fillRect(x, 0, x % 64 === 0 ? 4 : 2, H)
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    ctx.fillRect(x + 2, 0, 1, H)
  }
  grain(ctx, W, H, 8, 17)
  roofTex = toTexture(c)
  return roofTex
}

/* ---------------- ground ---------------- */

let plazaTex: THREE.CanvasTexture | null = null
/** Paved plaza around the stadium: large slabs, tyre marks, weathering. */
export function plazaTexture() {
  if (plazaTex) return plazaTex
  const S = 512
  const [c, ctx] = canvas(S, S)
  ctx.fillStyle = '#aeaca7'
  ctx.fillRect(0, 0, S, S)
  blotches(ctx, S, S, 40, 0.035, 21)
  ctx.fillStyle = 'rgba(0,0,0,0.05)'
  for (let k = 0; k < 4; k++) {
    ctx.fillRect(0, (k * S) / 4, S, 1)
    ctx.fillRect((k * S) / 4, 0, 1, S)
  }
  grain(ctx, S, S, 18, 23)
  plazaTex = toTexture(c)
  return plazaTex
}

let fieldTex: THREE.CanvasTexture | null = null
/** Covered floor footprint: the pitch is protected with grey tiles under the floor seats and stage. */
export const FLOOR_COVER = { x0: -66, x1: 24, z0: -33, z1: 33 }

/**
 * The arena floor inside the bowl, mapped over the ellipse (A-1) x (B-1):
 * running track ring, striped grass, faint pitch lines, and the covered floor area.
 */
export function fieldTexture() {
  if (fieldTex) return fieldTex
  const W = 2048
  const H = Math.round((W * (B - 1)) / (A - 1))
  const [c, ctx] = canvas(W, H)
  const ax = A - 1
  const bz = B - 1
  const px = (x: number) => ((x + ax) / (2 * ax)) * W
  const pz = (z: number) => ((z + bz) / (2 * bz)) * H
  const m = W / (2 * ax) // pixels per metre

  // running track (fills the whole ellipse first)
  ctx.fillStyle = '#a5523f'
  ctx.fillRect(0, 0, W, H)
  blotches(ctx, W, H, 40, 0.05, 31)
  // lane lines: concentric ellipses
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = Math.max(1, m * 0.06)
  for (let l = 0; l <= 8; l++) {
    const inset = 1 + l * 1.22
    ctx.beginPath()
    ctx.ellipse(W / 2, H / 2, (ax - inset) * m, (bz - inset) * m, 0, 0, Math.PI * 2)
    ctx.stroke()
  }

  // grass infield
  const gx = ax - 11.5
  const gz = bz - 11.5
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(W / 2, H / 2, gx * m, gz * m, 0, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = '#4f8a3a'
  ctx.fillRect(0, 0, W, H)
  // mowing stripes
  const stripe = 5.5
  for (let x = -ax, k = 0; x < ax; x += stripe, k++) {
    ctx.fillStyle = k % 2 ? 'rgba(255,255,230,0.07)' : 'rgba(0,30,0,0.07)'
    ctx.fillRect(px(x), 0, stripe * m + 1, H)
  }
  blotches(ctx, W, H, 50, 0.05, 37)
  // pitch markings (105 x 68)
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.lineWidth = Math.max(1.5, m * 0.12)
  ctx.strokeRect(px(-52.5), pz(-34), 105 * m, 68 * m)
  ctx.beginPath()
  ctx.moveTo(px(0), pz(-34))
  ctx.lineTo(px(0), pz(34))
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(px(0), pz(0), 9.15 * m, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeRect(px(36), pz(-20.16), 16.5 * m, 40.32 * m)
  ctx.restore()

  // protective floor tiles under the stage and floor seating
  const f = FLOOR_COVER
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(W / 2, H / 2, (ax - 0.3) * m, (bz - 0.3) * m, 0, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = '#5d5f63'
  ctx.fillRect(px(f.x0), pz(f.z0), (f.x1 - f.x0) * m, (f.z1 - f.z0) * m)
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'
  ctx.lineWidth = 1
  for (let x = f.x0; x <= f.x1; x += 2) {
    ctx.beginPath()
    ctx.moveTo(px(x), pz(f.z0))
    ctx.lineTo(px(x), pz(f.z1))
    ctx.stroke()
  }
  for (let z = f.z0; z <= f.z1; z += 2) {
    ctx.beginPath()
    ctx.moveTo(px(f.x0), pz(z))
    ctx.lineTo(px(f.x1), pz(z))
    ctx.stroke()
  }
  // edge shadow so the tiles look laid on top of the grass
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'
  ctx.lineWidth = 3
  ctx.strokeRect(px(f.x0), pz(f.z0), (f.x1 - f.x0) * m, (f.z1 - f.z0) * m)
  ctx.restore()

  grain(ctx, W, H, 16, 41)
  fieldTex = toTexture(c, false)
  return fieldTex
}


/* ---------------- night lighting ---------------- */

let facadeLightsTex: THREE.CanvasTexture | null = null
/**
 * Emissive map for the outer wall at night: lit concourse levels showing as warm
 * horizontal bands between the cladding fins. Same tiling as facadeTexture().
 */
export function facadeLightsTexture() {
  if (facadeLightsTex) return facadeLightsTex
  const W = 256
  const H = 256
  const [c, ctx] = canvas(W, H)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  const r = rng(77)
  // two lit concourse bands per tile, with fins breaking them up
  for (const [y, h, a] of [[40, 26, 0.95], [160, 18, 0.7]] as const) {
    for (let x = 0; x < W; x += 32) {
      const lum = a * (0.65 + r() * 0.35)
      ctx.fillStyle = `rgba(255,255,255,${lum})`
      ctx.fillRect(x + 6, y, 22, h)
    }
  }
  // thin LED line along the top edge
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.fillRect(0, 4, W, 3)
  facadeLightsTex = toTexture(c)
  facadeLightsTex.colorSpace = THREE.SRGBColorSpace
  return facadeLightsTex
}

let glowTex: THREE.CanvasTexture | null = null
/** Soft round glow for floodlights, street lights and lens-like halos. */
export function glowTexture() {
  if (glowTex) return glowTex
  const S = 128
  const [c, ctx] = canvas(S, S)
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.12, 'rgba(255,255,255,0.85)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.22)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  glowTex = toTexture(c, false)
  return glowTex
}

let windowsTex: THREE.CanvasTexture | null = null
let windowsLitTex: THREE.CanvasTexture | null = null
/** City block facades: [daytime colour map, night emissive map of lit windows]. */
export function cityWindowTextures() {
  if (windowsTex && windowsLitTex) return [windowsTex, windowsLitTex] as const
  const W = 256
  const H = 512
  const [c, ctx] = canvas(W, H)
  const [c2, ctx2] = canvas(W, H)
  ctx.fillStyle = '#4a4e58'
  ctx.fillRect(0, 0, W, H)
  ctx2.fillStyle = '#000'
  ctx2.fillRect(0, 0, W, H)
  const r = rng(99)
  const cols = 8
  const rows = 24
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const px = (x / cols) * W + 5
      const py = (y / rows) * H + 4
      const w = W / cols - 10
      const h = H / rows - 9
      ctx.fillStyle = '#2b2f38'
      ctx.fillRect(px, py, w, h)
      const on = r()
      if (on < 0.45) {
        const warm = r() < 0.7
        ctx2.fillStyle = warm ? `rgba(255,${200 + Math.floor(r() * 40)},${140 + Math.floor(r() * 50)},${0.55 + r() * 0.45})` : `rgba(190,215,255,${0.5 + r() * 0.4})`
        ctx2.fillRect(px, py, w, h)
      }
    }
  }
  windowsTex = toTexture(c)
  windowsLitTex = toTexture(c2)
  return [windowsTex, windowsLitTex] as const
}
