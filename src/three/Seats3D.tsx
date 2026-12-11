import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CATEGORIES, SECTION_BY_ID, bowlPoint, seatPosition, type Section } from '../data/venue'
import { useStore } from '../store'
import { anim } from './shared'

/**
 * One folding stadium seat, built from a few boxes and merged into a single geometry.
 * Local axes: +z = the way the seated person faces, y = up, origin = floor under the seat.
 */
function seatGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) => {
    const g = new THREE.BoxGeometry(w, h, d)
    if (tilt) g.rotateX(tilt)
    g.translate(x, y, z)
    parts.push(g)
  }
  box(0.46, 0.06, 0.4, 0, 0.44, 0.02) // seat pan
  box(0.46, 0.5, 0.05, 0, 0.74, -0.2, -0.16) // backrest, leaning back a little
  box(0.05, 0.04, 0.36, -0.255, 0.64, 0) // armrests
  box(0.05, 0.04, 0.36, 0.255, 0.64, 0)
  box(0.05, 0.44, 0.06, -0.255, 0.22, -0.12) // legs / side brackets
  box(0.05, 0.44, 0.06, 0.255, 0.22, -0.12)
  // merge by hand (no extra dependency): concatenate attributes
  let vCount = 0
  let iCount = 0
  for (const p of parts) {
    vCount += p.getAttribute('position').count
    iCount += p.getIndex()!.count
  }
  const pos = new Float32Array(vCount * 3)
  const nor = new Float32Array(vCount * 3)
  const idx = new Uint16Array(iCount)
  let vo = 0
  let io = 0
  for (const p of parts) {
    const pa = p.getAttribute('position')
    const na = p.getAttribute('normal')
    pos.set(pa.array as Float32Array, vo * 3)
    nor.set(na.array as Float32Array, vo * 3)
    const ia = p.getIndex()!.array
    for (let i = 0; i < ia.length; i++) idx[io + i] = ia[i] + vo
    vo += pa.count
    io += ia.length
    p.dispose()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  return g
}

const SEAT_GEO = typeof document === 'undefined' ? null : seatGeometry()
const NIGHT = new THREE.Color('#1a1322')
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3(1, 1, 1)
const _up = new THREE.Vector3(0, 1, 0)

function buildSeats(s: Section, geo: THREE.BufferGeometry, mat: THREE.Material) {
  const count = s.rowSeats.reduce((a, b) => a + b, 0)
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  let i = 0
  const g = s.geom
  s.rowSeats.forEach((n, ri) => {
    for (let num = 1; num <= n; num++) {
      const [x, y, z] = seatPosition(s, ri + 1, num)
      let yaw: number
      if (g.kind === 'floor') {
        yaw = -Math.PI / 2 // facing the stage (-x)
      } else {
        // face straight down the rake, towards the field
        const off = g.tier.off0 + (ri + 0.5) * g.tier.rowDepth
        const th = g.thetaA + ((num - 0.5) / n) * (g.thetaB - g.thetaA)
        const [ix, iz] = bowlPoint(th, off - 1)
        yaw = Math.atan2(ix - x, iz - z)
      }
      _q.setFromAxisAngle(_up, yaw)
      // seatPosition is on the seat surface; the raked floor sits ~0.1 m lower
      _p.set(x, y - (g.kind === 'floor' ? 0.2 : 0.1), z)
      _m.compose(_p, _q, _s)
      mesh.setMatrixAt(i++, _m)
    }
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.raycast = () => {}
  return mesh
}

/**
 * Real 3D seats for the section that is open. Only one section at a time,
 * so even phones only draw a few hundred seats in one call.
 */
export function Seats3D() {
  const sectionId = useStore((st) => st.sectionId)
  const mode = useStore((st) => st.mode)
  const open = mode !== 'map' && sectionId ? SECTION_BY_ID[sectionId] : null
  const mat = useMemo(() => new THREE.MeshLambertMaterial(), [])
  const base = useRef(new THREE.Color())
  const mesh = useMemo(() => {
    if (!open || !SEAT_GEO) return null
    base.current.set(CATEGORIES[open.category].color)
    return buildSeats(open, SEAT_GEO, mat)
  }, [open, mat])
  useEffect(() => () => mesh?.dispose(), [mesh])
  useFrame(() => {
    // plastic seat colour, darkened by the night like the rest of the stands but still
    // clearly the ticket colour, with a soft sheen from the stage lights
    mat.color.copy(base.current).lerp(NIGHT, anim.night * 0.55)
    mat.emissive.copy(base.current).multiplyScalar(0.12 * anim.night)
  })
  if (!mesh) return null
  return <primitive object={mesh} />
}
