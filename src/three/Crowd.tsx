import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { SECTIONS, SECTION_BY_ID, hash01, seatEye, seatPosition } from '../data/venue'
import { useStore } from '../store'
import { anim } from './shared'

const vert = /* glsl */ `
uniform float uTime; uniform float uScale; uniform float uPixelRatio; uniform vec3 uExclude;
uniform vec3 uColorA; uniform vec3 uColorB; uniform float uNight;
attribute float aPhase; attribute float aMix;
varying vec3 vColor; varying float vAlpha;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float tw = 0.6 + 0.4 * sin(uTime * (1.2 + aPhase * 2.5) + aPhase * 50.0);
  vColor = mix(uColorA, uColorB, aMix) * (0.55 + 0.6 * tw);
  float d = distance(position, uExclude);
  vAlpha = uNight * smoothstep(0.35, 0.9, d);
  gl_PointSize = clamp(0.3 * uScale / -mv.z, 1.3 * uPixelRatio, 9.0 * uPixelRatio);
  gl_Position = projectionMatrix * mv;
}
`
const frag = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main(){
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * (0.7 + a), a * vAlpha);
}
`

/** Thousands of twinkling lightsticks — one per occupied seat. */
export function Crowd() {
  const { gl } = useThree()
  const geo = useMemo(() => {
    let total = 0
    for (const s of SECTIONS) for (const n of s.rowSeats) total += n
    // preallocate typed arrays (faster to build, less memory than growing JS arrays)
    const pos = new Float32Array(total * 3)
    const phase = new Float32Array(total)
    const mix = new Float32Array(total)
    let i = 0
    for (const s of SECTIONS) {
      s.rowSeats.forEach((n, ri) => {
        for (let num = 1; num <= n; num++) {
          const key = `${s.id}:${ri + 1}:${num}`
          const r = hash01(key + 'o')
          if (r > 0.9) continue // a few empty seats
          const p = seatPosition(s, ri + 1, num)
          pos[i * 3] = p[0] + (r - 0.45) * 0.3
          pos[i * 3 + 1] = p[1] + 1.25 + r * 0.45
          pos[i * 3 + 2] = p[2] + (hash01(key + 'z') - 0.5) * 0.3
          phase[i] = hash01(key + 'p')
          mix[i] = r < 0.12 ? 1 : r * 0.35
          i++
        }
      })
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, i * 3), 3))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase.subarray(0, i), 1))
    g.setAttribute('aMix', new THREE.BufferAttribute(mix.subarray(0, i), 1))
    return g
  }, [])

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uScale: { value: 800 },
      uPixelRatio: { value: 1 },
      uExclude: { value: new THREE.Vector3(9999, 0, 0) },
      uColorA: { value: new THREE.Color() },
      uColorB: { value: new THREE.Color('#ffe6f6') },
      uNight: { value: 0 },
    }),
    [],
  )
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [uniforms],
  )

  const excludeKey = useRef('')

  useFrame((state) => {
    const cam = state.camera as THREE.PerspectiveCamera
    uniforms.uTime.value = anim.time
    // fewer visible lightsticks from the bird's-eye view so ticket colours stay readable
    uniforms.uNight.value = anim.night * (1 - 0.7 * anim.map)
    uniforms.uPixelRatio.value = gl.getPixelRatio()
    uniforms.uScale.value = (state.size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2))
    // crowd lightsticks sync to the show colour, like real fan lights
    uniforms.uColorA.value.copy(anim.color)
    const { mode, sectionId, seat } = useStore.getState()
    const key = mode === 'seat' && sectionId && seat ? `${sectionId}:${seat.row}:${seat.num}` : ''
    if (key !== excludeKey.current) {
      excludeKey.current = key
      if (key && sectionId && seat) {
        const e = seatEye(SECTION_BY_ID[sectionId], seat.row, seat.num)
        uniforms.uExclude.value.set(e[0], e[1], e[2])
      } else uniforms.uExclude.value.set(9999, 0, 0)
    }
  })

  return (
    <points geometry={geo} material={material} frustumCulled={false} renderOrder={4} raycast={() => null} />
  )
}
