import { useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { A, B, CATEGORIES, SECTIONS, THETA_MAX, TIERS, bowlPoint, type Section } from '../data/venue'
import { useStore } from '../store'
import { anim } from './shared'

const NIGHT_STAND = new THREE.Color('#1a1322')
const tmp = new THREE.Color()

function buildSectionGeometry(s: Section): THREE.BufferGeometry {
  const g = s.geom
  if (g.kind === 'floor') {
    const geo = new THREE.BoxGeometry(g.x1 - g.x0, 0.3, g.z1 - g.z0)
    geo.translate((g.x0 + g.x1) / 2, 0.15, (g.z0 + g.z1) / 2)
    return geo
  }
  const { tier, thetaA, thetaB } = g
  const offEnd = tier.off0 + tier.rows * tier.rowDepth
  const hEnd = tier.h0 + tier.rows * tier.rise
  // radial profile: front parapet, seating rake, back wall
  const profile: [number, number][] = [
    [tier.off0 - 0.2, tier.h0 - 1.3],
    [tier.off0, tier.h0 - 0.1],
    [offEnd, hEnd],
    [offEnd + 0.2, hEnd + (tier.id === 'upper' ? 4 : 2.6)],
  ]
  const steps = 10
  const pos: number[] = []
  for (const [off, y] of profile) {
    for (let k = 0; k <= steps; k++) {
      const [x, z] = bowlPoint(thetaA + ((thetaB - thetaA) * k) / steps, off)
      pos.push(x, y, z)
    }
  }
  const idx: number[] = []
  const w = steps + 1
  for (let p = 0; p < profile.length - 1; p++) {
    for (let k = 0; k < steps; k++) {
      const a = p * w + k
      const b = a + 1
      const c = a + w
      const d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

function SectionMesh({ s }: { s: Section }) {
  const geo = useMemo(() => buildSectionGeometry(s), [s])
  const mat = useRef<THREE.MeshLambertMaterial>(null)
  const hovered = useStore((st) => st.hovered === s.id)
  const selected = useStore((st) => st.sectionId === s.id)
  const mode = useStore((st) => st.mode)
  const base = useMemo(() => new THREE.Color(CATEGORIES[s.category].color), [s.category])

  const last = useRef({ n: -1, key: '' })

  useFrame(() => {
    const m = mat.current
    if (!m) return
    const n = anim.night
    const pulsing = selected && mode === 'section'
    // nothing to update unless the lighting, hover/selection or pulse changes
    const key = `${hovered}|${selected}|${mode}`
    if (!pulsing && last.current.key === key && Math.abs(last.current.n - n) < 1e-4) return
    last.current.n = n
    last.current.key = key
    // day: category colour; night: dark stands with a faint tint of the category
    const nightMix = selected && mode === 'section' ? 0.55 : 0.9
    tmp.copy(base).lerp(NIGHT_STAND, n * nightMix)
    if (hovered && mode === 'map') tmp.offsetHSL(0, 0, 0.1)
    m.color.copy(tmp)
    if (selected && mode === 'section') {
      const pulse = 0.25 + 0.15 * Math.sin(anim.time * 3)
      m.emissive.copy(base).multiplyScalar(pulse)
    } else {
      m.emissive.setRGB(0, 0, 0)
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
    >
      <meshLambertMaterial ref={mat} side={THREE.DoubleSide} />
    </mesh>
  )
}

function Labels() {
  const group = useRef<THREE.Group>(null)
  const { size } = useThree()
  const portrait = size.height > size.width
  const yaw = portrait ? Math.PI / 2 : 0
  useFrame(() => {
    if (group.current) group.current.visible = anim.night < 0.35
  })
  return (
    <group ref={group}>
      {SECTIONS.map((s) => (
        <group key={s.id} position={s.center} rotation={[0, yaw, 0]}>
          <Text
            rotation={[-Math.PI / 2, 0, 0]}
            fontSize={s.tier === 'floor' ? 2.6 : 4.2}
            color="#26212e"
            anchorX="center"
            anchorY="middle"
            renderOrder={10}
            material-depthTest={false}
          >
            {s.label}
          </Text>
        </group>
      ))}
      <group position={[-57, 2.2, 0]} rotation={[0, yaw, 0]}>
        <Text rotation={[-Math.PI / 2, 0, portrait ? 0 : Math.PI / 2]} fontSize={6} letterSpacing={0.2} color="#ffffff" anchorX="center" anchorY="middle" renderOrder={10} material-depthTest={false}>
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
  useFrame(() => {
    const m = mat.current
    if (!m) return
    m.opacity = anim.night * 0.85
    m.color.copy(anim.color).lerp(anim.color2, 0.5 + 0.5 * Math.sin(anim.time * 0.8))
  })
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial ref={mat} transparent side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  )
}

const dayGround = new THREE.Color('#dfe2e8')
const nightGround = new THREE.Color('#0d0a12')
const dayField = new THREE.Color('#d2d6de')
const nightField = new THREE.Color('#120e19')

function Ground() {
  const ground = useRef<THREE.MeshLambertMaterial>(null)
  const field = useRef<THREE.MeshLambertMaterial>(null)
  useFrame(() => {
    ground.current?.color.copy(dayGround).lerp(nightGround, anim.night)
    field.current?.color.copy(dayField).lerp(nightField, anim.night)
  })
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <circleGeometry args={[420, 64]} />
        <meshLambertMaterial ref={ground} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[A - 1, B - 1, 1]} position={[0, 0, 0]}>
        <circleGeometry args={[1, 96]} />
        <meshLambertMaterial ref={field} />
      </mesh>
    </group>
  )
}

export function Stadium() {
  return (
    <group>
      <Ground />
      {SECTIONS.map((s) => (
        <SectionMesh key={s.id} s={s} />
      ))}
      <RibbonBoard />
      <Labels />
    </group>
  )
}
