import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { bowlPoint } from '../data/venue'
import { FACADE_OFF, UPPER_END, UPPER_TOP, tinted } from './Stadium'
import { useStore } from '../store'
import { anim } from './shared'
import { cityWindowTextures, glowTexture } from './textures'

/** Deterministic PRNG so the city is the same on every load. */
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

/** Glowing points that fade in after dark. */
function GlowPoints({ positions, color, size, strength = 1, hdr = 1 }: { positions: number[]; color: string; size: number; strength?: number; hdr?: number }) {
  // hdr > 1 pushes the colour past white so the bloom pass turns it into a halo
  const col = useMemo(() => new THREE.Color(color).multiplyScalar(hdr), [color, hdr])
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    return g
  }, [positions])
  const mat = useRef<THREE.PointsMaterial>(null)
  useFrame(() => {
    if (mat.current) mat.current.opacity = anim.night * strength
  })
  return (
    <points geometry={geo} raycast={() => null} renderOrder={6}>
      <pointsMaterial
        ref={mat}
        map={glowTexture()}
        color={col}
        size={size}
        sizeAttenuation
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  )
}

/** Floodlight rows along the inner edge of the roof ring, aimed down at the pitch. */
function Floodlights() {
  const positions = useMemo(() => {
    const out: number[] = []
    const n = 150
    for (let k = 0; k < n; k++) {
      const th = (k / n) * Math.PI * 2
      const [x, z] = bowlPoint(th, UPPER_END + 0.8)
      out.push(x, UPPER_TOP + 0.2, z)
    }
    return out
  }, [])
  // a few big flood banks, like the clusters on real stadium roofs
  const banks = useMemo(() => {
    const out: number[] = []
    const n = 16
    for (let k = 0; k < n; k++) {
      const th = ((k + 0.5) / n) * Math.PI * 2
      const [x, z] = bowlPoint(th, UPPER_END + 1.5)
      out.push(x, UPPER_TOP + 0.6, z)
    }
    return out
  }, [])
  const mode = useStore((st) => st.mode)
  return (
    <group visible={mode !== 'section'}>
      <GlowPoints positions={positions} color="#fff3df" size={9} strength={1} hdr={1.4} />
      <GlowPoints positions={banks} color="#ffffff" size={30} strength={0.75} hdr={1.4} />
    </group>
  )
}

/** Warm light spill on the plaza around the building, like the glow in aerial night photos. */
function Halo() {
  const geo = useMemo(() => {
    const pos: number[] = []
    const col: number[] = []
    const idx: number[] = []
    const steps = 160
    const rings: [number, number][] = [
      [FACADE_OFF, 1],
      [FACADE_OFF + 22, 0.45],
      [FACADE_OFF + 70, 0],
    ]
    const c = new THREE.Color('#ffa9c0')
    rings.forEach(([off, a]) => {
      for (let k = 0; k <= steps; k++) {
        const [x, z] = bowlPoint((k / steps) * Math.PI * 2, off)
        pos.push(x, 0.05, z)
        col.push(c.r * a, c.g * a, c.b * a)
      }
    })
    const w = steps + 1
    for (let r = 0; r < rings.length - 1; r++)
      for (let k = 0; k < steps; k++) {
        const a = r * w + k
        idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.setIndex(idx)
    return g
  }, [])
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    if (mat.current) mat.current.opacity = anim.night * 0.55
  })
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshBasicMaterial ref={mat} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
    </mesh>
  )
}

const BLOCK = 34 // city grid pitch (m), streets run between blocks
const CITY_IN = 185 // clear plaza radius around the stadium
const CITY_OUT = 900

/** City blocks with lit windows and street lights, in one draw call each. */
function City() {
  const { mesh, lights } = useMemo(() => {
    const r = rng(2027)
    const mats: THREE.Matrix4[] = []
    const lights: number[] = []
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    for (let gx = -CITY_OUT; gx <= CITY_OUT; gx += BLOCK) {
      for (let gz = -CITY_OUT; gz <= CITY_OUT; gz += BLOCK) {
        const d = Math.hypot(gx * 0.85, gz)
        if (d < CITY_IN || d > CITY_OUT) continue
        // street lights on the block corners
        lights.push(gx - BLOCK / 2, 5, gz - BLOCK / 2)
        if (r() < 0.12) continue // parks and open lots
        // 1–4 buildings per block, taller further out
        const n = 1 + Math.floor(r() * 3.2)
        for (let b = 0; b < n; b++) {
          const w = 8 + r() * 12
          const dpt = 8 + r() * 12
          // low-rise near the stadium, towers further out
          const h = 6 + r() * r() * (14 + ((d - CITY_IN) / (CITY_OUT - CITY_IN)) * 110)
          const x = gx + (r() - 0.5) * (BLOCK - 10 - w)
          const z = gz + (r() - 0.5) * (BLOCK - 10 - dpt)
          m.compose(new THREE.Vector3(x, h / 2, z), q, new THREE.Vector3(w, h, dpt))
          mats.push(m.clone())
        }
      }
    }
    const [day, lit] = cityWindowTextures()
    const walls = tinted(
      new THREE.MeshLambertMaterial({ map: day, emissiveMap: lit, emissive: new THREE.Color('#ffffff') }),
      '#1a1a22',
      '#4a4d5a',
    )
    const roofs = tinted(new THREE.MeshLambertMaterial({ color: '#3d4049' }), '#121218', '#24262e')
    const geo = new THREE.BoxGeometry(1, 1, 1)
    // BoxGeometry groups: 0 +x, 1 -x, 2 +y (roof), 3 -y, 4 +z, 5 -z
    const mesh = new THREE.InstancedMesh(geo, [walls, walls, roofs, roofs, walls, walls], mats.length)
    mats.forEach((mm, i) => mesh.setMatrixAt(i, mm))
    mesh.instanceMatrix.needsUpdate = true
    mesh.raycast = () => {}
    return { mesh, lights }
  }, [])

  // ring road around the stadium plaza, lined with lights
  const roadLights = useMemo(() => {
    const out: number[] = []
    for (const off of [FACADE_OFF + 95, FACADE_OFF + 105]) {
      const n = 110
      for (let k = 0; k < n; k++) {
        const [x, z] = bowlPoint((k / n) * Math.PI * 2, off)
        out.push(x, 5, z)
      }
    }
    return out
  }, [])

  return (
    <group>
      <primitive object={mesh} />
      <GlowPoints positions={lights} color="#ffc98a" size={7} strength={0.8} hdr={1.6} />
      <GlowPoints positions={roadLights} color="#ffd6a0" size={5} strength={0.9} hdr={1.8} />
    </group>
  )
}

/** Everything that frames the stadium at night: floodlights, light spill, city. */
export function Surroundings() {
  return (
    <group>
      <Floodlights />
      <Halo />
      <City />
    </group>
  )
}
