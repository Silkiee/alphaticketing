import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { DESKTOP_BREAKPOINT } from '../three/CameraRig'
import { MapInfo, SeatInfo, SectionInfo } from './PanelContent'

export function useIsDesktop() {
  const q = `(min-width: ${DESKTOP_BREAKPOINT}px)`
  const [match, setMatch] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const on = () => setMatch(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [q])
  return match
}

function Content() {
  const mode = useStore((s) => s.mode)
  const sectionId = useStore((s) => s.sectionId)
  return (
    <div className="content-fade" key={mode + (sectionId ?? '')}>
      {mode === 'map' ? <MapInfo /> : mode === 'section' ? <SectionInfo /> : <SeatInfo />}
    </div>
  )
}

export function Panel() {
  const desktop = useIsDesktop()
  const setSheetHeight = useStore((s) => s.setSheetHeight)
  useEffect(() => {
    if (desktop) setSheetHeight(0)
  }, [desktop, setSheetHeight])
  if (desktop) {
    return (
      <aside className="side-panel" aria-label="Seat details">
        <div className="side-scroll">
          <Content />
        </div>
      </aside>
    )
  }
  return (
    <BottomSheet>
      <Content />
    </BottomSheet>
  )
}

type Snap = 'peek' | 'half' | 'full'
const PEEK = 168

function snapHeight(snap: Snap, vh: number) {
  if (snap === 'peek') return PEEK
  if (snap === 'half') return Math.round(vh * 0.5)
  return Math.round(vh * 0.88)
}

/** Google Maps–style bottom sheet with three snap points. */
function BottomSheet({ children }: { children: ReactNode }) {
  const mode = useStore((s) => s.mode)
  const setSheetHeight = useStore((s) => s.setSheetHeight)
  const [vh, setVh] = useState(window.innerHeight)
  const [snap, setSnap] = useState<Snap>('peek')
  const [drag, setDrag] = useState<number | null>(null)
  const start = useRef({ y: 0, h: 0, moved: false })
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const on = () => setVh(window.innerHeight)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])

  // open the sheet to the right height for each step
  useEffect(() => {
    setSnap(mode === 'section' ? 'half' : 'peek')
    scroller.current?.scrollTo({ top: 0 })
  }, [mode])

  const height = drag ?? snapHeight(snap, vh)

  useEffect(() => {
    // the 3D view centres itself in the space above the sheet (capped so it never gets too small)
    setSheetHeight(Math.min(snapHeight(snap, vh), Math.round(vh * 0.5)))
  }, [snap, vh, setSheetHeight])

  const onDown = (e: React.PointerEvent) => {
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    start.current = { y: e.clientY, h: height, moved: false }
    setDrag(height)
  }
  const onMove = (e: React.PointerEvent) => {
    if (drag === null) return
    const dy = start.current.y - e.clientY
    if (Math.abs(dy) > 4) start.current.moved = true
    setDrag(Math.max(PEEK * 0.8, Math.min(vh * 0.92, start.current.h + dy)))
  }
  const onUp = () => {
    if (drag === null) return
    const h = drag
    setDrag(null)
    if (!start.current.moved) {
      setSnap((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek'))
      return
    }
    const options: Snap[] = ['peek', 'half', 'full']
    let best: Snap = 'peek'
    let bestD = Infinity
    for (const o of options) {
      const d = Math.abs(snapHeight(o, vh) - h)
      if (d < bestD) {
        bestD = d
        best = o
      }
    }
    setSnap(best)
  }

  return (
    <section className={'sheet' + (drag !== null ? ' dragging' : '')} style={{ height }} aria-label="Seat details">
      <div
        className="sheet-handle"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="button"
        aria-label={snap === 'full' ? 'Collapse details' : 'Expand details'}
      >
        <span />
      </div>
      <div className="sheet-scroll" ref={scroller}>
        {children}
      </div>
    </section>
  )
}
