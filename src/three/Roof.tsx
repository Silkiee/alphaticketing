import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { A, B } from '../data/venue'
import { anim } from './shared'

const AR = A + 82
const BR = B + 82
const RIM = 55
const RISE = 30

function roofY(x: number, z: number) {
  const r2 = (x / AR) ** 2 + (z / BR) ** 2
  return RIM + RISE * Math.max(0, 1 - r2)
}

/** Dome roof lattice: main arches, purlins and diagonal bracing, drawn as thin lines. */
export function Roof() {
  const geo = useMemo(() => {
    const pts: number[] = []
    const seg = (x0: number, z0: number, x1: number, z1: number, steps: number) => {
      let px = x0
      let pz = z0
      for (let k = 1; k <= steps; k++) {
        const x = x0 + ((x1 - x0) * k) / steps
        const z = z0 + ((z1 - z0) * k) / steps
        const in0 = (px / AR) ** 2 + (pz / BR) ** 2 <= 1
        const in1 = (x / AR) ** 2 + (z / BR) ** 2 <= 1
        if (in0 && in1) pts.push(px, roofY(px, pz), pz, x, roofY(x, z), z)
        px = x
        pz = z
      }
    }
    // primary arches spanning north–south
    for (let x = -AR; x <= AR; x += 11) seg(x, -BR, x, BR, 60)
    // purlins running east–west
    for (let z = -BR; z <= BR; z += 22) seg(-AR, z, AR, z, 60)
    // diagonal bracing
    for (let d = -2 * AR; d <= 2 * AR; d += 26) {
      seg(d - BR, -BR, d + BR, BR, 70)
      seg(d + BR, -BR, d - BR, BR, 70)
    }
    // rim ring
    for (let k = 0; k < 160; k++) {
      const a0 = (k / 160) * Math.PI * 2
      const a1 = ((k + 1) / 160) * Math.PI * 2
      pts.push(Math.cos(a0) * AR, RIM, Math.sin(a0) * BR, Math.cos(a1) * AR, RIM, Math.sin(a1) * BR)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [])
  const mat = useRef<THREE.LineBasicMaterial>(null)
  const line = useRef<THREE.LineSegments>(null)
  useFrame(() => {
    if (!mat.current || !line.current) return
    // dome lattice only from inside the bowl; from above it would hide the map
    line.current.visible = anim.night > 0.05 && anim.map < 0.95
    mat.current.opacity = anim.night * 0.16 * (1 - anim.map)
    // the roof picks up a hint of the show colour, like in real concert photos
    mat.current.color.setRGB(0.45, 0.42, 0.52).lerp(anim.color, 0.35)
  })
  return (
    <lineSegments ref={line} geometry={geo} raycast={() => null}>
      <lineBasicMaterial ref={mat} transparent depthWrite={false} />
    </lineSegments>
  )
}
