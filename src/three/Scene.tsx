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
import { Seats3D } from './Seats3D'
import { Stage } from './Stage'
import { Surroundings } from './Surroundings'
import { MAP_BG, NIGHT_BG, SHOW_PALETTE, anim } from './shared'
import { setMaxAnisotropy } from './textures'

const PERIOD = 9
const SKY = new THREE.Color('#e6eefb')
const SUN = new THREE.Color('#fff2df')
const FLOOD = new THREE.Color('#eef4ff')
/** cool floodlit sky fill for the bird's-eye view */
const MAP_SKY = new THREE.Color('#d6e6ff')
const SMALL_SCREEN = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 768
/** Shadow resolution: sharper on desktop, lighter on phones. */
const SHADOW_MAP = SMALL_SCREEN ? 2048 : 4096

/** Clock, colour cycle, background, fog and ambient light — driven by anim.night */
function Atmosphere() {
  const { scene, gl } = useThree()
  gl.shadowMap.autoUpdate = false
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
    const map = anim.map
    ;(scene.background as THREE.Color).copy(MAP_BG).lerp(NIGHT_BG, night)
    const fog = scene.fog as THREE.FogExp2
    fog.color.copy(NIGHT_BG).lerp(anim.color, 0.08 * (1 - map))
    // thin haze from the bird's-eye view, thicker show haze inside the bowl
    fog.density = night * THREE.MathUtils.lerp(0.0032, 0.0005, map)
    if (hemi.current) {
      hemi.current.intensity = THREE.MathUtils.lerp(1.35, THREE.MathUtils.lerp(0.55, 1.35, map), night)
      hemi.current.color.copy(SKY).lerp(anim.color, night * 0.6 * (1 - map)).lerp(MAP_SKY, night * map)
    }
    // daylight sun by day; at night the same light acts as the stadium floodlights
    if (sun.current) {
      sun.current.intensity = THREE.MathUtils.lerp(2.7, 0.35 + 2.7 * map, night)
      sun.current.color.copy(SUN).lerp(FLOOD, night)
    }
    // Nothing that casts a shadow ever moves, so the shadow map is only redrawn
    // while the scene is still loading in — saves a full extra render pass on phones.
    if (anim.time < 6) gl.shadowMap.needsUpdate = true
  })
  return (
    <>
      <hemisphereLight ref={hemi} groundColor="#7a7064" />
      {/* key light from high over the far (north) roof: soft roof shadows on the far stands, like an aerial photo */}
      <directionalLight
        ref={sun}
        position={[40, 220, -110]}
        castShadow
        shadow-mapSize={[SHADOW_MAP, SHADOW_MAP]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
        shadow-camera-left={-175}
        shadow-camera-right={175}
        shadow-camera-top={175}
        shadow-camera-bottom={-175}
        shadow-camera-near={50}
        shadow-camera-far={600}
      />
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
      shadows="percentage"
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 400, 200], fov: 32, near: 1, far: 2000 }}
      onCreated={(s) => {
        setMaxAnisotropy(s.gl.capabilities.getMaxAnisotropy())
        if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__r3f = s
      }}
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
      <Surroundings />
      <Seats3D />
      <Stage />
      <Crowd />
      <Roof />
      <SeatMarker />
    </Canvas>
  )
}
