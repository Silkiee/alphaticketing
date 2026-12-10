import { useEffect, useRef, useState } from 'react'
import { CATEGORIES, SECTION_BY_ID } from '../data/venue'
import { useStore } from '../store'
import { controls } from '../three/shared'
import { IconTarget } from './icons'
import { useIsDesktop } from './Panel'

function TopBar() {
  const mode = useStore((s) => s.mode)
  const sectionId = useStore((s) => s.sectionId)
  const backToMap = useStore((s) => s.backToMap)
  const backToSection = useStore((s) => s.backToSection)
  return (
    <nav className={'topbar' + (mode === 'map' ? '' : ' dark')} aria-label="Progress">
      <span className="brand">ALPHA</span>
      <ol className="crumbs">
        <li>
          <button onClick={backToMap} aria-current={mode === 'map' ? 'step' : undefined}>Map</button>
        </li>
        {sectionId && (
          <li>
            <button onClick={backToSection} aria-current={mode === 'section' ? 'step' : undefined}>Sec {SECTION_BY_ID[sectionId].label}</button>
          </li>
        )}
        {mode === 'seat' && (
          <li>
            <button aria-current="step">Your view</button>
          </li>
        )}
      </ol>
    </nav>
  )
}

function LookHint() {
  const mode = useStore((s) => s.mode)
  const seat = useStore((s) => s.seat)
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (mode !== 'seat') return setShow(false)
    setShow(true)
    const t = setTimeout(() => setShow(false), 4500)
    return () => clearTimeout(t)
  }, [mode, seat])
  if (mode !== 'seat') return null
  return (
    <div className={'look-hint' + (show ? ' on' : '')} aria-hidden={!show}>
      <span className="hand" />
      Drag to look around
    </div>
  )
}

function Recenter() {
  const mode = useStore((s) => s.mode)
  if (mode !== 'seat') return null
  return (
    <button className="fab" onClick={() => { controls.yaw = 0; controls.pitch = 0; controls.zoom = 1 }} aria-label="Recenter view on the stage">
      <IconTarget />
    </button>
  )
}

function MapHint() {
  const mode = useStore((s) => s.mode)
  const desktop = useIsDesktop()
  if (mode !== 'map') return null
  return <div className="map-hint">{desktop ? 'Click a section · drag to pan · scroll to zoom' : 'Tap a section · pinch to zoom'}</div>
}

function Tooltip() {
  const hovered = useStore((s) => s.hovered)
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef({ x: 0, y: 0 })
  // follow the mouse by moving the element directly — no React re-render per pointer move
  useEffect(() => {
    const on = (e: PointerEvent) => {
      last.current = { x: e.clientX, y: e.clientY }
      if (ref.current) ref.current.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`
    }
    window.addEventListener('pointermove', on, { passive: true })
    return () => window.removeEventListener('pointermove', on)
  }, [])
  if (!hovered) return null
  const s = SECTION_BY_ID[hovered]
  const c = CATEGORIES[s.category]
  const { x, y } = last.current
  return (
    <div ref={ref} className="tooltip" style={{ transform: `translate(${x + 14}px, ${y + 14}px)` }}>
      <i style={{ background: c.color }} />
      <b>{s.label}</b> {c.label} · ${c.price}
    </div>
  )
}

function Toast() {
  const toast = useStore((s) => s.toast)
  return (
    <div className={'toast' + (toast ? ' on' : '')} role="status" aria-live="polite">
      {toast}
    </div>
  )
}

export function Overlay() {
  return (
    <>
      <TopBar />
      <MapHint />
      <LookHint />
      <Recenter />
      <Tooltip />
      <Toast />
    </>
  )
}
