import { useRef, useState } from 'react'
import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { SECTION_BY_ID, seatPosition } from '../data/venue'
import { useStore } from '../store'
import { CameraRig } from './CameraRig'
import { Crowd } from './Crowd'
import { Roof } from './Roof'
import { Stadium } from './Stadium'
import { Stage } from './Stage'
import { MAP_BG, NIGHT_BG, SHOW_PALETTE, anim } from './shared'

const PERIOD = 9

/** Clock, colour cycle, background, fog and ambient light — driven by anim.night */
function Atmosphere() {
  const { scene } = useThree()
  const hemi = useRef<THREE.HemisphereLight>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  if (!scene.fog) scene.fog = new THREE.FogExp2(NIGHT_BG.getHex(), 0)
  if (!(scene.background instanceof THREE.Color)) scene.background = MAP_BG.clone()

  useFrame((_, dt) => {
    anim.time += Math.min(dt, 0.05)
    const n = SHOW_PALETTE.length
    const cycle = anim.time / PERIOD
    const i = Math.floor(cycle) % n
    const f = THREE.MathUtils.smoothstep((cycle % 1) * PERIOD, PERIOD - 3, PERIOD)
    anim.color.copy(SHOW_PALETTE[i]).lerp(SHOW_PALETTE[(i + 1) % n], f)
    anim.color2.copy(SHOW_PALETTE[(i + 1) % n]).lerp(SHOW_PALETTE[(i + 2) % n], f)

    const night = anim.night
    ;(scene.background as THREE.Color).copy(MAP_BG).lerp(NIGHT_BG, night)
    const fog = scene.fog as THREE.FogExp2
    fog.color.copy(NIGHT_BG).lerp(anim.color, 0.08)
    fog.density = night * 0.0032
    if (hemi.current) {
      hemi.current.intensity = THREE.MathUtils.lerp(2.4, 0.55, night)
      hemi.current.color.setRGB(1, 1, 1).lerp(anim.color, night * 0.6)
    }
    if (sun.current) sun.current.intensity = THREE.MathUtils.lerp(1.4, 0, night)
  })
  return (
    <>
      <hemisphereLight ref={hemi} groundColor="#6b6475" />
      <directionalLight ref={sun} position={[60, 200, 120]} />
    </>
  )
}

/** Pin that shows which seat is selected while browsing a section */
function SeatMarker() {
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = group.current
    if (!g) return
    const { mode, sectionId, seat } = useStore.getState()
    if (mode !== 'section' || !sectionId || !seat) {
      g.visible = false
      return
    }
    const p = seatPosition(SECTION_BY_ID[sectionId], seat.row, seat.num)
    g.visible = true
    g.position.set(p[0], p[1], p[2])
    const bob = Math.sin(anim.time * 3) * 0.25
    g.children[0].position.y = 3.2 + bob
    g.children[2].scale.setScalar(1 + 0.25 * Math.sin(anim.time * 4))
  })
  return (
    <group ref={group} visible={false}>
      <mesh rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.8, 2.2, 20]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
      <mesh position={[0, 1, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 2, 6]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.15, 0]}>
        <ringGeometry args={[0.6, 0.9, 32]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

const MAX_DPR = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1)

export function Scene() {
  // Full sharpness by default; only drops resolution if a device can't keep a smooth frame rate.
  const [dpr, setDpr] = useState(MAX_DPR)
  return (
    <Canvas
      className="scene-canvas"
      dpr={dpr}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 400, 200], fov: 32, near: 1, far: 2000 }}
      onCreated={(s) => { if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__r3f = s }}
      onPointerMissed={() => useStore.getState().setHovered(null)}
    >
      {/* steps resolution down while frames are slow and back up as soon as they recover — never locks low */}
      <PerformanceMonitor
        onDecline={() => setDpr((d) => Math.max(1, +(d - 0.25).toFixed(2)))}
        onIncline={() => setDpr((d) => Math.min(MAX_DPR, +(d + 0.25).toFixed(2)))}
      />
      <Atmosphere />
      <CameraRig />
      <Stadium />
      <Stage />
      <Crowd />
      <Roof />
      <SeatMarker />
    </Canvas>
  )
}
