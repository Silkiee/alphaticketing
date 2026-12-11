import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { A, B, LOOK_TARGET, SECTION_BY_ID, seatEye, type Section } from '../data/venue'
import { useStore } from '../store'
import { anim, controls } from './shared'

export const DESKTOP_BREAKPOINT = 768
export const PANEL_WIDTH = 392

/** Screen area not covered by the side panel / bottom sheet. */
function layout(w: number, h: number, sheet: number) {
  if (w >= DESKTOP_BREAKPOINT) {
    const panel = Math.min(PANEL_WIDTH, w * 0.42) + 16
    return { ox: panel / 2, oy: 0, ew: w - panel, eh: h }
  }
  return { ox: 0, oy: sheet / 2, ew: w, eh: Math.max(120, h - sheet) }
}

const MAP_FOV = 32
// tilted enough to see the building's outer wall and roof, like an aerial photo
const MAP_TILT = THREE.MathUtils.degToRad(38)
const HALF_X = A + 80
const HALF_Z = B + 80

const _stage = new THREE.Vector3()
const _c = new THREE.Vector3()
const _away = new THREE.Vector3()
const DIR_PORTRAIT = new THREE.Vector3(Math.sin(MAP_TILT), Math.cos(MAP_TILT), 0)
const DIR_LANDSCAPE = new THREE.Vector3(0, Math.cos(MAP_TILT), Math.sin(MAP_TILT))

function sectionView(s: Section, pos: THREE.Vector3, look: THREE.Vector3) {
  // Hover behind and above the section, looking toward the stage, so the user
  // sees the highlighted block in the foreground and the stage in the distance.
  const [cx, cy, cz] = s.center
  const stage = _stage.set(LOOK_TARGET[0], 4, LOOK_TARGET[2])
  const c = _c.set(cx, s.geom.kind === 'floor' ? 0 : cy - 6, cz)
  const away = _away.set(c.x - stage.x, 0, c.z - stage.z).normalize()
  const back = s.geom.kind === 'floor' ? 24 : 34
  const up = s.geom.kind === 'floor' ? 24 : 30
  pos.copy(c).addScaledVector(away, back)
  pos.y = c.y + up
  look.copy(c).lerp(stage, 0.1)
}

export function CameraRig() {
  const { camera, size, gl } = useThree()
  const cam = camera as THREE.PerspectiveCamera
  const rig = useMemo(
    () => ({ pos: new THREE.Vector3(0, 400, 200), look: new THREE.Vector3(), fov: MAP_FOV, tPos: new THREE.Vector3(), tLook: new THREE.Vector3() }),
    [],
  )

  // ---- pointer input: drag to look (seat), drag to pan (map), pinch / wheel to zoom ----
  useEffect(() => {
    const el = gl.domElement
    const pts = new Map<number, { x: number; y: number }>()
    let pinch = 0

    const wpp = () => {
      const { sheetHeight } = useStore.getState()
      const L = layout(el.clientWidth, el.clientHeight, sheetHeight)
      const dist = mapDistance(L.ew, L.eh, el.clientHeight, el.clientHeight > el.clientWidth) / controls.mapZoom
      return (2 * dist * Math.tan(THREE.MathUtils.degToRad(MAP_FOV) / 2)) / el.clientHeight
    }

    const down = (e: PointerEvent) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pts.size === 2) {
        const [a, b] = [...pts.values()]
        pinch = Math.hypot(a.x - b.x, a.y - b.y)
      }
    }
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId)
      if (!p) return
      const dx = e.clientX - p.x
      const dy = e.clientY - p.y
      p.x = e.clientX
      p.y = e.clientY
      const mode = useStore.getState().mode
      if (pts.size === 2) {
        const [a, b] = [...pts.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch > 0) zoomBy(mode, d / pinch)
        pinch = d
        return
      }
      if (mode === 'seat') {
        const radPerPx = THREE.MathUtils.degToRad(cam.fov) / el.clientHeight
        controls.yaw += dx * radPerPx
        controls.pitch = THREE.MathUtils.clamp(controls.pitch + dy * radPerPx, -1.1, 1.1)
      } else if (mode === 'map') {
        const k = wpp()
        if (el.clientHeight > el.clientWidth) {
          controls.mapPanZ += dx * k
          controls.mapPanX -= dy * k
        } else {
          controls.mapPanX -= dx * k
          controls.mapPanZ -= dy * k
        }
        controls.mapPanX = THREE.MathUtils.clamp(controls.mapPanX, -130, 130)
        controls.mapPanZ = THREE.MathUtils.clamp(controls.mapPanZ, -120, 120)
      }
    }
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId)
      if (pts.size < 2) pinch = 0
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zoomBy(useStore.getState().mode, Math.exp(-e.deltaY * 0.0015))
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [gl, cam])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const { mode, sectionId, seat, sheetHeight } = useStore.getState()
    const { width: w, height: h } = size
    const L = layout(w, h, sheetHeight)
    const portrait = h > w
    let fov = MAP_FOV

    if (mode === 'map' || !sectionId) {
      const dist = mapDistance(L.ew, L.eh, h, portrait) / controls.mapZoom
      rig.tLook.set(controls.mapPanX, 0, controls.mapPanZ)
      const dir = portrait ? DIR_PORTRAIT : DIR_LANDSCAPE
      rig.tPos.copy(rig.tLook).addScaledVector(dir, dist)
    } else {
      const s = SECTION_BY_ID[sectionId]
      if (mode === 'section' || !seat) {
        sectionView(s, rig.tPos, rig.tLook)
        fov = portrait ? 62 : 48
      } else {
        const e = seatEye(s, seat.row, seat.num)
        rig.tPos.set(e[0], e[1], e[2])
        const dx = LOOK_TARGET[0] - e[0]
        const dy = LOOK_TARGET[1] - e[1]
        const dz = LOOK_TARGET[2] - e[2]
        const yaw = Math.atan2(dx, dz) + controls.yaw
        const pitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz)) + controls.pitch, -1.3, 1.3)
        rig.tLook.set(
          e[0] + Math.sin(yaw) * Math.cos(pitch) * 20,
          e[1] + Math.sin(pitch) * 20,
          e[2] + Math.cos(yaw) * Math.cos(pitch) * 20,
        )
        // ~75° horizontal field of view, close to natural human vision
        const aspect = L.ew / L.eh
        const base = THREE.MathUtils.clamp(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(37.5)) / aspect), 0.75, 1.45)
        // the camera frustum spans the full canvas; scale so the visible area keeps that FOV
        const vf = 2 * Math.atan((Math.tan(base / 2) * h) / L.eh)
        fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(vf / 2) / controls.zoom))
      }
    }

    // smooth flight
    const k = 1 - Math.exp(-dt * (mode === 'seat' ? 2.4 : 2.0))
    rig.pos.lerp(rig.tPos, k)
    rig.look.lerp(rig.tLook, 1 - Math.exp(-dt * 3.2))
    rig.fov += (fov - rig.fov) * k
    // in seat mode user input should feel immediate once arrived
    if (mode === 'seat' && rig.pos.distanceTo(rig.tPos) < 0.5) rig.look.lerp(rig.tLook, 1 - Math.exp(-dt * 14))

    cam.position.copy(rig.pos)
    cam.lookAt(rig.look)
    cam.fov = rig.fov
    cam.near = mode === 'map' ? 2 : 0.1
    cam.far = 2000
    cam.setViewOffset(w, h, L.ox, L.oy, w, h)

    // always concert night; the map view only eases how brightly the bowl is lit
    anim.night += (1 - anim.night) * (1 - Math.exp(-dt * 1.6))
    const mapTarget = mode === 'map' ? 1 : 0
    anim.map += (mapTarget - anim.map) * (1 - Math.exp(-dt * 1.6))
  })

  return null
}

function mapDistance(ew: number, eh: number, h: number, portrait: boolean) {
  const t = Math.tan(THREE.MathUtils.degToRad(MAP_FOV) / 2)
  const halfH = portrait ? HALF_Z : HALF_X
  const halfV = (portrait ? HALF_X : HALF_Z) * Math.cos(MAP_TILT) + 20
  // a little extra room so the city around the stadium shows too
  return Math.max(halfV / ((t * eh) / h), halfH / ((t * ew) / h)) * 1.32
}

function zoomBy(mode: string, factor: number) {
  if (mode === 'seat') controls.zoom = THREE.MathUtils.clamp(controls.zoom * factor, 1, 5)
  else if (mode === 'map') controls.mapZoom = THREE.MathUtils.clamp(controls.mapZoom * factor, 1, 5)
}
