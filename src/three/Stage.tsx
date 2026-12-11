import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { RUNWAY, STAGE, TBAR } from '../data/venue'
import { LABEL_FONT, anim } from './shared'

const DAY_DECK = new THREE.Color('#2b2533')
const NIGHT_DECK = new THREE.Color('#141019')
const WHITE = new THREE.Color(1, 1, 1)

/* ---------- LED screens ---------- */

const screenVert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
`
const screenFrag = /* glsl */ `
uniform float uTime; uniform vec3 uColor; uniform vec3 uColor2; uniform float uOn;
varying vec2 vUv;
void main(){
  vec2 uv = vUv;
  float waves = 0.5 + 0.5*sin(uv.x*9.0 + uTime*0.9 + sin(uv.y*3.0 + uTime*0.5)*1.8);
  float glow = smoothstep(0.85, 0.0, length((uv - vec2(0.5,0.42))*vec2(1.0,1.6)));
  vec3 col = mix(uColor*0.25, mix(uColor, uColor2, waves), 0.35 + 0.65*glow);
  col += vec3(1.0,0.95,1.0) * glow * 0.35;
  float flicker = 0.94 + 0.06*sin(uTime*19.0)*sin(uTime*5.3);
  vec3 day = vec3(0.82,0.83,0.86);
  gl_FragColor = vec4(mix(day, col*flicker, uOn), 1.0);
}
`

function Screen(props: { width: number; height: number; position: [number, number, number]; rotationY: number }) {
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() }, uOn: { value: 0 } }),
    [],
  )
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: screenVert, fragmentShader: screenFrag, uniforms, toneMapped: false }),
    [uniforms],
  )
  useFrame(() => {
    uniforms.uTime.value = anim.time
    uniforms.uColor.value.copy(anim.color)
    uniforms.uColor2.value.copy(anim.color2)
    uniforms.uOn.value = anim.night
  })
  return (
    <group position={props.position} rotation={[0, props.rotationY, 0]}>
      <mesh material={material}>
        <planeGeometry args={[props.width, props.height]} />
      </mesh>
      {/* dark frame */}
      <mesh position={[0, 0, -0.3]}>
        <boxGeometry args={[props.width + 0.8, props.height + 0.8, 0.4]} />
        <meshLambertMaterial color="#1b1820" />
      </mesh>
    </group>
  )
}

/* ---------- Light beams ---------- */

const beamVert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
`
const beamFrag = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity;
varying vec2 vUv;
void main(){
  float along = pow(vUv.y, 2.2);
  float edge = sin(vUv.x * 3.14159 * 2.0) * 0.5 + 0.5;
  edge = 0.55 + 0.45 * edge;
  gl_FragColor = vec4(uColor, along * edge * uOpacity);
}
`

const BEAM_LEN = 95
function makeBeamGeometry(radius: number) {
  const g = new THREE.ConeGeometry(radius, BEAM_LEN, 24, 1, true)
  g.translate(0, -BEAM_LEN / 2, 0)
  g.rotateX(-Math.PI / 2) // beam now extends along +z from the origin (apex)
  return g
}

function Beam({ origin, phase, aim, radius, white }: { origin: THREE.Vector3; phase: number; aim: THREE.Vector3; radius: number; white?: boolean }) {
  const ref = useRef<THREE.Mesh>(null)
  const geo = useMemo(() => makeBeamGeometry(radius), [radius])
  const uniforms = useMemo(() => ({ uColor: { value: new THREE.Color() }, uOpacity: { value: 0 } }), [])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: beamVert,
        fragmentShader: beamFrag,
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [uniforms],
  )
  const target = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const t = anim.time
    // slow, smooth sweep — no strobing
    target.set(
      aim.x + Math.sin(t * 0.35 + phase) * 18,
      aim.y + Math.sin(t * 0.27 + phase * 1.7) * 10,
      aim.z + Math.cos(t * 0.31 + phase) * 28,
    )
    ref.current?.lookAt(target)
    if (white) uniforms.uColor.value.setRGB(1, 0.96, 0.92)
    else uniforms.uColor.value.copy(anim.color).lerp(anim.color2, 0.5 + 0.5 * Math.sin(t * 0.5 + phase))
    // gentle breathing intensity
    uniforms.uOpacity.value = anim.night * (0.16 + 0.07 * Math.sin(t * 0.9 + phase * 2.1))
  })
  return (
    <mesh ref={ref} position={origin} geometry={geo} material={material} renderOrder={5} raycast={() => null} />
  )
}

/* ---------- Glow sprites (par cans / LED points) ---------- */

function useGlowTexture() {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const ctx = c.getContext('2d')!
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.25, 'rgba(255,255,255,0.6)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }, [])
}

function ParLights() {
  const tex = useGlowTexture()
  const refs = useRef<(THREE.Sprite | null)[]>([])
  const positions = useMemo(() => {
    const out: [number, number, number][] = []
    for (let i = 0; i < 13; i++) out.push([STAGE.x1 - 0.6, 23.5, -21 + i * 3.5])
    for (let i = 0; i < 9; i++) out.push([STAGE.x1 + 0.3, STAGE.h + 0.4, -18 + i * 4.5])
    return out
  }, [])
  useFrame(() => {
    const t = anim.time
    refs.current.forEach((s, i) => {
      if (!s) return
      const m = s.material as THREE.SpriteMaterial
      // a soft chase that runs along the truss, with a subtle flicker
      const chase = 0.5 + 0.5 * Math.sin(t * 2.2 - i * 0.55)
      const flick = 0.9 + 0.1 * Math.sin(t * 31 + i * 7.1)
      m.opacity = anim.night * (0.25 + 0.75 * chase * chase) * flick
      m.color.copy(i % 3 === 0 ? anim.color2 : anim.color).lerp(WHITE, 0.35)
    })
  })
  return (
    <group>
      {positions.map((p, i) => (
        <sprite key={i} ref={(el) => { refs.current[i] = el }} position={p} scale={[2.6, 2.6, 2.6]}>
          <spriteMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
    </group>
  )
}

/* ---------- Performers (for a sense of scale) ---------- */

function Performers() {
  const group = useRef<THREE.Group>(null)
  const xs: [number, number][] = [[-51.5, -6], [-51.2, -3], [-51, 0], [-51.2, 3], [-51.5, 6]]
  useFrame(() => {
    const g = group.current
    if (!g) return
    g.children.forEach((c, i) => {
      c.position.y = STAGE.h + 0.88 + Math.abs(Math.sin(anim.time * 2.4 + i)) * 0.12
      c.rotation.y = Math.sin(anim.time * 0.8 + i) * 0.6
    })
  })
  return (
    <group ref={group}>
      {xs.map(([x, z], i) => (
        <mesh key={i} position={[x, STAGE.h + 0.88, z]}>
          <capsuleGeometry args={[0.24, 1.25, 4, 10]} />
          <meshBasicMaterial color="#f6eefc" toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

/* ---------- Stage structure ---------- */

function Deck() {
  const mats = useRef<THREE.MeshLambertMaterial[]>([])
  const edge = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    mats.current.forEach((m) => m && m.color.copy(DAY_DECK).lerp(NIGHT_DECK, anim.night))
    if (edge.current) {
      edge.current.opacity = anim.night
      edge.current.color.copy(anim.color).lerp(WHITE, 0.4)
    }
  })
  const reg = (i: number) => (m: THREE.MeshLambertMaterial | null) => {
    if (m) mats.current[i] = m
  }
  const sw = STAGE.x1 - STAGE.x0
  const sd = STAGE.z1 - STAGE.z0
  const rl = RUNWAY.x1 - RUNWAY.x0
  const tw = TBAR.x1 - TBAR.x0
  const td = TBAR.z1 - TBAR.z0
  return (
    <group>
      <mesh position={[(STAGE.x0 + STAGE.x1) / 2, STAGE.h / 2, 0]}>
        <boxGeometry args={[sw, STAGE.h, sd]} />
        <meshLambertMaterial ref={reg(0)} />
      </mesh>
      <mesh position={[(RUNWAY.x0 + RUNWAY.x1) / 2, RUNWAY.h / 2, 0]}>
        <boxGeometry args={[rl, RUNWAY.h, RUNWAY.halfWidth * 2]} />
        <meshLambertMaterial ref={reg(1)} />
      </mesh>
      <mesh position={[(TBAR.x0 + TBAR.x1) / 2, TBAR.h / 2, 0]}>
        <boxGeometry args={[tw, TBAR.h, td]} />
        <meshLambertMaterial ref={reg(2)} />
      </mesh>
      {/* glowing edge strips on the runway and T-bar */}
      <group>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[(RUNWAY.x0 + RUNWAY.x1) / 2, RUNWAY.h + 0.02, side * (RUNWAY.halfWidth - 0.1)]}>
            <boxGeometry args={[rl, 0.06, 0.15]} />
            <meshBasicMaterial ref={side === 1 ? edge : undefined} transparent toneMapped={false} color="#ffffff" opacity={0} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function Truss() {
  const mat = useMemo(() => new THREE.MeshLambertMaterial({ color: '#2a2530' }), [])
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    if (group.current) group.current.visible = anim.night > 0.15
  })
  const bars: { p: [number, number, number]; s: [number, number, number] }[] = []
  const H = 24
  for (const z of [-24, 24]) for (const x of [-63, -51]) bars.push({ p: [x, H / 2, z], s: [0.7, H, 0.7] })
  bars.push({ p: [-51, H, 0], s: [0.8, 0.8, 49] })
  bars.push({ p: [-63, H, 0], s: [0.8, 0.8, 49] })
  bars.push({ p: [-57, H, -24], s: [12, 0.8, 0.8] })
  bars.push({ p: [-57, H, 24], s: [12, 0.8, 0.8] })
  bars.push({ p: [-57, H + 0.1, 0], s: [12, 0.6, 0.6] })
  return (
    <group ref={group}>
      {bars.map((b, i) => (
        <mesh key={i} position={b.p} material={mat}>
          <boxGeometry args={b.s} />
        </mesh>
      ))}
    </group>
  )
}

export function Stage() {
  const beams = useMemo(() => {
    const out: { origin: THREE.Vector3; aim: THREE.Vector3; phase: number; radius: number; white?: boolean }[] = []
    for (let i = 0; i < 8; i++) {
      const z = -21 + i * 6
      out.push({
        origin: new THREE.Vector3(-51.5, 23.5, z),
        aim: new THREE.Vector3(30, 30 + (i % 3) * 12, z * 3.2),
        phase: i * 0.9,
        radius: 2.6,
      })
    }
    // two narrow white spots onto the performers / runway
    out.push({ origin: new THREE.Vector3(-30, 40, -40), aim: new THREE.Vector3(-51, 2, 0), phase: 0.3, radius: 1.4, white: true })
    out.push({ origin: new THREE.Vector3(-30, 40, 40), aim: new THREE.Vector3(-20, 2, 0), phase: 2.1, radius: 1.4, white: true })
    return out
  }, [])

  return (
    <group>
      <Deck />
      <Truss />
      <Screen width={34} height={15} position={[-63.6, 12.5, 0]} rotationY={Math.PI / 2} />
      <Screen width={10} height={6} position={[-58, 14, -30]} rotationY={Math.PI / 2 - 0.35} />
      <Screen width={10} height={6} position={[-58, 14, 30]} rotationY={Math.PI / 2 + 0.35} />
      <ScreenTitle />
      <Performers />
      <ParLights />
      {beams.map((b, i) => (
        <Beam key={i} {...b} />
      ))}
      <StageGlow />
    </group>
  )
}

function ScreenTitle() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (!ref.current) return
    const m = ref.current.material as THREE.MeshBasicMaterial
    m.opacity = anim.night * (0.85 + 0.15 * Math.sin(anim.time * 1.3))
  })
  return (
    <Text
              font={LABEL_FONT}
      ref={ref}
      position={[-63.2, 13, 0]}
      rotation={[0, Math.PI / 2, 0]}
      fontSize={4.2}
      letterSpacing={0.35}
      color="#ffffff"
      anchorX="center"
      anchorY="middle"
      material-transparent
      material-toneMapped={false}
    >
      ALPHA
    </Text>
  )
}

/** Soft light spill from the stage that tints the floor and nearby stands */
function StageGlow() {
  const light = useRef<THREE.PointLight>(null)
  const light2 = useRef<THREE.PointLight>(null)
  useFrame(() => {
    if (light.current) {
      light.current.intensity = anim.night * 2.2
      light.current.color.copy(anim.color)
    }
    if (light2.current) {
      light2.current.intensity = anim.night * 1.2
      light2.current.color.copy(anim.color2)
    }
  })
  return (
    <>
      <pointLight ref={light} position={[-45, 25, 0]} distance={260} decay={0} />
      <pointLight ref={light2} position={[40, 60, 0]} distance={300} decay={0} />
    </>
  )
}
