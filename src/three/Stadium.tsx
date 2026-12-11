import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { A, B, CATEGORIES, SEAT_WIDTH, SECTIONS, THETA_MAX, TIERS, bowlPoint, type Section, type TierSpec } from '../data/venue'
import { useStore } from '../store'
import { LABEL_FONT, anim } from './shared'
import {
  CONCRETE_TILE,
  SEATS_PER_TILE,
  UNSOLD_SEAT,
  categorySeatTexture,
  facadeLightsTexture,
  concreteTexture,
  facadeTexture,
  fieldTexture,
  plazaTexture,
  roofTexture,
  seatTexture,
} from './textures'

const NIGHT_STAND = new THREE.Color('#1a1322')
const WHITE = new THREE.Color(1, 1, 1)
const tmp = new THREE.Color()
const tmp2 = new THREE.Color()

/* ---------------- geometry helpers ---------------- */

type P2 = [number, number] // [offset from inner ellipse, height]

/** Accumulates quads swept around the bowl, with UVs and material groups. */
class Sweep {
  pos: number[] = []
  uv: number[] = []
  idx: number[] = []
  groups: { start: number; count: number; mat: number }[] = []

  /**
   * Adds a strip between profile points p0 → p1 swept from thA to thB.
   * uvAt(t, s) maps (t along the arc 0..1, s across the strip 0..1) to texture coords.
   */
  strip(p0: P2, p1: P2, thA: number, thB: number, steps: number, mat: number, uvAt: (t: number, s: number) => [number, number]) {
    const base = this.pos.length / 3
    const start = this.idx.length
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const th = thA + (thB - thA) * t
      for (let j = 0; j < 2; j++) {
        const p = j ? p1 : p0
        const [x, z] = bowlPoint(th, p[0])
        this.pos.push(x, p[1], z)
        this.uv.push(...uvAt(t, j))
      }
    }
    // keep faces pointing up/inward whichever way round the arc is swept
    const flip = thB < thA
    for (let k = 0; k < steps; k++) {
      const a = base + k * 2
      if (flip) this.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      else this.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
    const g = this.groups[this.groups.length - 1]
    if (g && g.mat === mat && g.start + g.count === start) g.count += this.idx.length - start
    else this.groups.push({ start, count: this.idx.length - start, mat })
  }

  build() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    geo.setIndex(this.idx)
    for (const g of this.groups) geo.addGroup(g.start, g.count, g.mat)
    geo.computeVertexNormals()
    return geo
  }
}

/** Approximate arc length along the bowl at a given offset. */
function arcLength(thA: number, thB: number, off: number) {
  let len = 0
  const n = 24
  let [px, pz] = bowlPoint(thA, off)
  for (let k = 1; k <= n; k++) {
    const [x, z] = bowlPoint(thA + ((thB - thA) * k) / n, off)
    len += Math.hypot(x - px, z - pz)
    px = x
    pz = z
  }
  return len
}

const SEAT = 0
const CONCRETE = 1

/** One block of raked seating: front parapet, seat rows, back wall. */
function addSeatBlock(sw: Sweep, tier: TierSpec, thetaA: number, thetaB: number) {
  const offEnd = tier.off0 + tier.rows * tier.rowDepth
  const hEnd = tier.h0 + tier.rows * tier.rise
  const backH = tier.id === 'upper' ? 4 : 2.6
  const steps = Math.max(4, Math.ceil(Math.abs(thetaB - thetaA) * 60))
  const midLen = arcLength(thetaA, thetaB, (tier.off0 + offEnd) / 2)
  const uSeats = midLen / (SEAT_WIDTH * SEATS_PER_TILE)
  const uConc = midLen / CONCRETE_TILE
  const front: P2 = [tier.off0 - 0.2, tier.h0 - 1.3]
  const rakeA: P2 = [tier.off0, tier.h0 - 0.1]
  const rakeB: P2 = [offEnd, hEnd]
  const top: P2 = [offEnd + 0.2, hEnd + backH]
  sw.strip(front, rakeA, thetaA, thetaB, steps, CONCRETE, (t, s) => [t * uConc, (s * 1.2) / CONCRETE_TILE])
  sw.strip(rakeA, rakeB, thetaA, thetaB, steps, SEAT, (t, s) => [t * uSeats, s * tier.rows])
  sw.strip(rakeB, top, thetaA, thetaB, steps, CONCRETE, (t, s) => [t * uConc, (s * backH) / CONCRETE_TILE])
}

function buildSectionGeometry(s: Section): THREE.BufferGeometry {
  const g = s.geom
  if (g.kind === 'floor') {
    // BoxGeometry face groups: 0 +x, 1 -x, 2 +y (top), 3 -y, 4 +z, 5 -z. The top carries the seat rows.
    const geo = new THREE.BoxGeometry(g.x1 - g.x0, 0.3, g.z1 - g.z0)
    geo.translate((g.x0 + g.x1) / 2, 0.15, (g.z0 + g.z1) / 2)
    // planar mapping from above: seats run along z, rows step away from the stage along x
    const p = geo.getAttribute('position')
    const uv = geo.getAttribute('uv')
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, (p.getZ(i) - g.z0) / (SEAT_WIDTH * SEATS_PER_TILE), (p.getX(i) - g.x0) / 0.95)
    }
    geo.clearGroups()
    for (let f = 0; f < 6; f++) geo.addGroup(f * 6, 6, f === 2 ? SEAT : CONCRETE)
    return geo
  }
  const sw = new Sweep()
  addSeatBlock(sw, g.tier, g.thetaA, g.thetaB)
  return sw.build()
}

/* ---------------- shared materials ---------------- */

/** Materials whose colour fades from daylight to the dark concert look. */
const nightTinted: { mat: THREE.MeshLambertMaterial; night: THREE.Color; mapNight: THREE.Color }[] = []
/** night = colour inside the bowl during the show; mapNight = colour from the bird's-eye view at night */
export function tinted(mat: THREE.MeshLambertMaterial, night = '#221c2b', mapNight = '#b4bfd2') {
  nightTinted.push({ mat, night: new THREE.Color(night), mapNight: new THREE.Color(mapNight) })
  return mat
}

function mapGlow(mat: THREE.MeshLambertMaterial) {
  mat.userData.mapGlow = true
  return mat
}

let shared: ReturnType<typeof makeShared> | null = null
function makeShared() {
  return {
    concrete: tinted(new THREE.MeshLambertMaterial({ map: concreteTexture() })),
    // the continuous bowl under the sections: pushed back in depth so the seats always win
    bowl: tinted(new THREE.MeshLambertMaterial({ map: concreteTexture(), polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 8 })),
    floorEdge: tinted(new THREE.MeshLambertMaterial({ color: '#3b3d42' }), '#111014', '#4a4c55'),
    unsold: tinted(new THREE.MeshLambertMaterial({ map: seatTexture(UNSOLD_SEAT) }), '#141118', '#b9c1d0'),
    facade: tinted(
      new THREE.MeshLambertMaterial({ map: facadeTexture(), emissiveMap: facadeLightsTexture(), emissive: new THREE.Color('#ffe6c4') }),
      '#19151f',
      '#6a6a7c',
    ),
    // the roof canopy is washed from below by the floodlights, so it glows softly at night
    roof: tinted(new THREE.MeshLambertMaterial({ map: roofTexture(), emissive: new THREE.Color('#5a6478') }), '#1b1722', '#f2f4fa'),
    // the pitch is floodlit: from above it glows, inside the show it falls dark
    field: mapGlow(tinted(new THREE.MeshLambertMaterial({ map: fieldTexture(), emissiveMap: fieldTexture(), emissive: new THREE.Color('#6f7f6a') }), '#151119', '#ffffff')),
    plaza: tinted(new THREE.MeshLambertMaterial({ map: plazaTexture() }), '#0d0a12', '#555566'),
  }
}
function materials() {
  if (!shared) shared = makeShared()
  return shared
}

/* ---------------- sections ---------------- */

function SectionMesh({ s }: { s: Section }) {
  const geo = useMemo(() => buildSectionGeometry(s), [s])
  const seatMat = useMemo(() => new THREE.MeshLambertMaterial({ map: categorySeatTexture(s.category) }), [s.category])
  const hovered = useStore((st) => st.hovered === s.id)
  const selected = useStore((st) => st.sectionId === s.id)
  const mode = useStore((st) => st.mode)
  // once a section is open its real 3D seats take over, so the painted rows become bare steps
  const open3D = selected && mode !== 'map'
  const mats = useMemo(() => {
    const edge = s.tier === 'floor' ? materials().floorEdge : materials().concrete
    return [open3D ? edge : seatMat, edge]
  }, [seatMat, s.tier, open3D])
  const base = useMemo(() => new THREE.Color(CATEGORIES[s.category].color), [s.category])

  const last = useRef({ n: -1, key: '' })

  useEffect(() => () => seatMat.dispose(), [seatMat])

  useFrame(() => {
    const m = seatMat
    const n = anim.night
    const map = anim.map
    const pulsing = selected && mode === 'section'
    // nothing to update unless the lighting, hover/selection or pulse changes
    const key = `${hovered}|${selected}|${mode}`
    const lighting = n + map * 7
    if (!pulsing && last.current.key === key && Math.abs(last.current.n - lighting) < 1e-4) return
    last.current.n = lighting
    last.current.key = key
    // Bird's-eye at night: seats lit by the floodlights with a soft glow in their ticket colour.
    // Zoomed in: dark stands keeping a faint tint, so the show lights take over.
    const nightMix = pulsing ? 0.55 : THREE.MathUtils.lerp(0.9, 0.1, map)
    m.color.copy(WHITE).lerp(NIGHT_STAND, n * nightMix)
    if (pulsing) {
      const pulse = 0.25 + 0.15 * Math.sin(anim.time * 3)
      m.emissive.copy(base).multiplyScalar(pulse)
    } else if (hovered && mode === 'map') {
      m.emissive.copy(base).multiplyScalar(0.55)
    } else {
      m.emissive.copy(base).multiplyScalar(0.14 * map * n)
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8) return
    const st = useStore.getState()
    if (st.mode === 'seat') return
    e.stopPropagation()
    st.selectSection(s.id)
  }

  return (
    <mesh
      geometry={geo}
      material={mats}
      castShadow={s.tier !== 'floor'}
      receiveShadow
      onClick={onClick}
      onPointerOver={(e) => {
        if (e.pointerType !== 'mouse' || useStore.getState().mode !== 'map') return
        e.stopPropagation()
        useStore.getState().setHovered(s.id)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        if (useStore.getState().hovered === s.id) useStore.getState().setHovered(null)
        document.body.style.cursor = ''
      }}
    />
  )
}

/* ---------------- the building around the sections ---------------- */

const UPPER = TIERS[2]
export const UPPER_END = UPPER.off0 + UPPER.rows * UPPER.rowDepth
export const UPPER_TOP = UPPER.h0 + UPPER.rows * UPPER.rise + 4
export const FACADE_OFF = UPPER_END + 2.5
export const ROOF_OUT = UPPER_END + 13

/**
 * Concrete bowl under and between the sections (aisles, concourse ledges),
 * the seats behind the stage that aren't on sale, the outer facade and the roof edge.
 */
function Structure() {
  const { bowl, unsold, facade, roof } = useMemo(() => {
    const TWO_PI = Math.PI * 2
    // continuous concrete bowl, sitting just under the section surfaces
    const bowlSw = new Sweep()
    const drop = 0.25
    const prof: P2[] = [[0, 0]]
    for (const t of TIERS) {
      const offEnd = t.off0 + t.rows * t.rowDepth
      const hEnd = t.h0 + t.rows * t.rise
      const backH = t.id === 'upper' ? 4 : 2.6
      prof.push([t.off0 - 0.2, t.h0 - 1.3 - drop], [t.off0, t.h0 - 0.1 - drop], [offEnd, hEnd - drop], [offEnd + 0.2, hEnd + backH - drop])
    }
    prof.push([FACADE_OFF, UPPER_TOP - drop])
    const ring = (sw: Sweep, profile: P2[], mat: number, uvScale: number) => {
      for (let i = 0; i < profile.length - 1; i++) {
        const a = profile[i]
        const b = profile[i + 1]
        sw.strip(a, b, 0, TWO_PI, 240, mat, (t, s) => {
          const p = s ? b : a
          return [(t * arcLength(0, TWO_PI, p[0])) / uvScale, (p[0] + p[1]) / uvScale]
        })
      }
    }
    ring(bowlSw, prof, 0, CONCRETE_TILE)

    // seats behind the stage: same tiers, split into blocks with aisles, not clickable
    const unsoldSw = new Sweep()
    for (const t of TIERS) {
      const sectionSpan = (2 * THETA_MAX) / t.count
      const start = THETA_MAX
      const end = TWO_PI - THETA_MAX
      const n = Math.max(1, Math.round((end - start) / sectionSpan))
      const span = (end - start) / n
      const gap = sectionSpan * 0.05
      for (let i = 0; i < n; i++) addSeatBlock(unsoldSw, t, start + i * span + gap / 2, start + (i + 1) * span - gap / 2)
    }

    // outer facade
    const facadeSw = new Sweep()
    const fLen = arcLength(0, TWO_PI, FACADE_OFF)
    // swept top → bottom so the faces point outward
    facadeSw.strip([FACADE_OFF, UPPER_TOP], [FACADE_OFF, 0], 0, TWO_PI, 240, 0, (t, s) => [(t * fLen) / 8, ((1 - s) * UPPER_TOP) / 16])

    // roof edge ring: standing-seam metal sloping gently outward, with a fascia
    const roofSw = new Sweep()
    const rLen = arcLength(0, TWO_PI, (UPPER_END + ROOF_OUT) / 2)
    const r0: P2 = [UPPER_END + 0.2, UPPER_TOP + 0.6]
    const r1: P2 = [ROOF_OUT, UPPER_TOP - 1.2]
    const r2: P2 = [ROOF_OUT + 0.3, UPPER_TOP - 3]
    roofSw.strip(r0, r1, 0, TWO_PI, 240, 0, (t, s) => [(t * rLen) / 4, s * 3])
    roofSw.strip(r1, r2, 0, TWO_PI, 240, 0, (t, s) => [(t * rLen) / 4, s * 0.3])
    return { bowl: bowlSw.build(), unsold: unsoldSw.build(), facade: facadeSw.build(), roof: roofSw.build() }
  }, [])
  const mode = useStore((st) => st.mode)
  const m = materials()
  const unsoldMats = useMemo(() => [m.unsold, m.concrete], [m])
  return (
    <group>
      <mesh geometry={bowl} material={m.bowl} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={unsold} material={unsoldMats} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={facade} material={m.facade} castShadow receiveShadow raycast={() => null} />
      {/* the fly-in camera hovers behind the section and would look through the roof */}
      <mesh geometry={roof} material={m.roof} castShadow receiveShadow raycast={() => null} visible={mode !== 'section'} />
    </group>
  )
}

function Labels() {
  const group = useRef<THREE.Group>(null)
  const { size } = useThree()
  const portrait = size.height > size.width
  const yaw = portrait ? Math.PI / 2 : 0
  useFrame(() => {
    if (group.current) group.current.visible = anim.map > 0.5
  })
  return (
    <group ref={group}>
      {SECTIONS.map((s) => {
        const fs = s.tier === 'floor' ? 2.6 : 4.2
        return (
          <group key={s.id} position={s.center} rotation={[0, yaw, 0]}>
            <Text
              font={LABEL_FONT}
              rotation={[-Math.PI / 2, 0, 0]}
              fontSize={fs}
              color="#ffffff"
              outlineWidth={fs * 0.07}
              outlineBlur={fs * 0.1}
              outlineColor="#000000"
              outlineOpacity={0.75}
              anchorX="center"
              anchorY="middle"
              renderOrder={10}
              material-depthTest={false}
            >
              {s.label}
            </Text>
          </group>
        )
      })}
      <group position={[-57, 2.2, 0]} rotation={[0, yaw, 0]}>
        <Text font={LABEL_FONT} rotation={[-Math.PI / 2, 0, portrait ? 0 : Math.PI / 2]} fontSize={6} letterSpacing={0.2} color="#ffffff" anchorX="center" anchorY="middle" renderOrder={10} material-depthTest={false}>
          STAGE
        </Text>
      </group>
    </group>
  )
}

/** Glowing LED ribbon boards along the front of the middle tier */
function RibbonBoard() {
  const geo = useMemo(() => {
    const t = TIERS[1]
    const pos: number[] = []
    const idx: number[] = []
    const steps = 160
    for (let k = 0; k <= steps; k++) {
      const th = THETA_MAX - (2 * THETA_MAX * k) / steps
      const [x, z] = bowlPoint(th, t.off0 - 0.25)
      pos.push(x, t.h0 - 1.3, z, x, t.h0 - 0.4, z)
      if (k < steps) {
        const a = k * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    return g
  }, [])
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const mesh = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const m = mat.current
    if (!m || !mesh.current) return
    mesh.current.visible = anim.night > 0.01
    m.opacity = anim.night * 0.85
    m.color.copy(anim.color).lerp(anim.color2, 0.5 + 0.5 * Math.sin(anim.time * 0.8))
  })
  return (
    <mesh ref={mesh} geometry={geo} raycast={() => null}>
      <meshBasicMaterial ref={mat} transparent side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  )
}

function Ground() {
  const m = materials()
  const plazaGeo = useMemo(() => {
    const g = new THREE.CircleGeometry(1300, 64)
    const uv = g.getAttribute('uv')
    // one plaza texture tile ≈ 40 m
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 65, uv.getY(i) * 65)
    return g
  }, [])
  return (
    <group>
      <mesh geometry={plazaGeo} material={m.plaza} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow raycast={() => null} />
      <mesh material={m.field} rotation={[-Math.PI / 2, 0, 0]} scale={[A - 1, B - 1, 1]} position={[0, 0, 0]} receiveShadow raycast={() => null}>
        <circleGeometry args={[1, 96]} />
      </mesh>
    </group>
  )
}

/** Fades every structural material between the daylight map and the concert night. */
function NightTint() {
  const last = useRef(-1)
  useFrame(() => {
    const n = anim.night
    const map = anim.map
    if (Math.abs(n + map * 7 - last.current) < 1e-4) return
    last.current = n + map * 7
    // from the bird's-eye view the floodlit building stays readable; inside it falls dark
    for (const { mat, night, mapNight } of nightTinted) {
      mat.color.copy(tmp.copy(WHITE).lerp(tmp2.copy(night).lerp(mapNight, map), n))
      // lit windows / floodlit roof glow after dark; the pitch only from the bird's-eye view
      mat.emissiveIntensity = n * (mat.userData.mapGlow ? map : 1)
    }
  })
  return null
}

export function Stadium() {
  return (
    <group>
      <NightTint />
      <Ground />
      <Structure />
      {SECTIONS.map((s) => (
        <SectionMesh key={s.id} s={s} />
      ))}
      <RibbonBoard />
      <Labels />
    </group>
  )
}
