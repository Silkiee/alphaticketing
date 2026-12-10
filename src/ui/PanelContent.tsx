import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import { CATEGORIES, CATEGORY_ORDER, SECTION_BY_ID, isTaken, sectionSeatCount, type Section } from '../data/venue'
import { seatMetrics } from '../lib/metrics'
import { useStore } from '../store'
import { controls } from '../three/shared'
import { MiniMap } from './MiniMap'
import { IconBack, IconEye, IconMap, IconPerson, IconRuler, IconSeat, IconTarget, IconZoomIn, IconZoomOut, IconArrowUp } from './icons'

function CategoryChip({ section }: { section: Section }) {
  const c = CATEGORIES[section.category]
  return (
    <span className="chip" style={{ ['--chip' as string]: c.color }}>
      <i />
      {c.label}
    </span>
  )
}

/* ------------------------------ Map ------------------------------ */

export function MapInfo() {
  return (
    <div className="pc">
      <div className="hero">
        <div className="hero-glow" />
        <div className="hero-kicker">World Tour 2027 · Singapore</div>
        <div className="hero-title">ALPHA</div>
        <div className="hero-meta">Sat 13 Mar 2027 · 7:30 pm · National Stadium</div>
      </div>
      <div className="pc-body">
        <p className="lead">
          <strong>Tap any section</strong> to fly in, pick your exact seat, and see the stage the way you'll see it on the night.
        </p>
        <h3 className="h3">Ticket categories</h3>
        <ul className="cats">
          {CATEGORY_ORDER.map((id) => (
            <li key={id}>
              <span className="swatch" style={{ background: CATEGORIES[id].color }} />
              <span className="cat-name">{CATEGORIES[id].label}</span>
              <span className="cat-price">${CATEGORIES[id].price}</span>
            </li>
          ))}
        </ul>
        <p className="fine">
          All distances are modelled to scale in metres. Seat availability and prices are simulated for this demo. Booking fees not included.
        </p>
      </div>
    </div>
  )
}

/* ---------------------------- Section ---------------------------- */

interface GridRow {
  row: number
  seats: { num: number; taken: boolean }[]
}

/** One row of seats. Memoised so a tap only re-renders the rows whose selection changed. */
const SeatRow = memo(function SeatRow({ row, seats, selectedNum }: GridRow & { selectedNum: number }) {
  return (
    <div className="grid-row">
      <span className="row-label">{row}</span>
      <div className="row-seats">
        {seats.map(({ num, taken }) => {
          const sel = selectedNum === num
          return (
            <button
              key={num}
              data-row={row}
              data-num={num}
              className={'seat' + (taken ? ' taken' : '') + (sel ? ' sel' : '')}
              disabled={taken}
              aria-label={`Row ${row} seat ${num}${taken ? ', taken' : ''}`}
              aria-pressed={sel}
            />
          )
        })}
      </div>
      <span className="row-label">{row}</span>
    </div>
  )
})

function SeatGrid({ section }: { section: Section }) {
  const seat = useStore((s) => s.seat)
  const chooseSeat = useStore((s) => s.chooseSeat)
  const scrollRef = useRef<HTMLDivElement>(null)
  const rows = section.rowSeats.length

  // centre the pre-selected seat inside the grid only (never scroll the whole panel)
  useEffect(() => {
    const box = scrollRef.current
    const el = box?.querySelector<HTMLElement>('.seat.sel')
    if (!box || !el) return
    const b = box.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    box.scrollLeft += r.left - b.left - b.width / 2 + r.width / 2
    box.scrollTop += r.top - b.top - b.height / 2 + r.height / 2
    // only on section change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section.id])

  const grid = useMemo(() => {
    const out: GridRow[] = []
    for (let r = rows; r >= 1; r--) {
      const n = section.rowSeats[r - 1]
      out.push({ row: r, seats: Array.from({ length: n }, (_, i) => ({ num: i + 1, taken: isTaken(section.id, r, i + 1) })) })
    }
    return out
  }, [section, rows])

  // one delegated click handler for the whole grid instead of one per seat
  const onClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = (e.target as HTMLElement).closest<HTMLButtonElement>('button.seat')
      if (!el || el.disabled) return
      chooseSeat(Number(el.dataset.row), Number(el.dataset.num))
    },
    [chooseSeat],
  )

  return (
    <div className="grid-wrap">
      <div className="grid-scroll" ref={scrollRef}>
        <div className="grid" onClick={onClick}>
          {grid.map((g) => (
            <SeatRow key={g.row} row={g.row} seats={g.seats} selectedNum={seat?.row === g.row ? seat.num : -1} />
          ))}
        </div>
      </div>
      <div className="stage-dir">
        <IconArrowUp /> {section.tier === 'floor' ? 'Row 1 is nearest the stage' : 'Row 1 is at the front, facing the field'}
      </div>
      <div className="legend">
        <span><i className="seat" /> Available</span>
        <span><i className="seat taken" /> Taken</span>
        <span><i className="seat sel" /> Selected</span>
      </div>
    </div>
  )
}

export function SectionInfo() {
  const sectionId = useStore((s) => s.sectionId)!
  const seat = useStore((s) => s.seat)
  const preview = useStore((s) => s.preview)
  const backToMap = useStore((s) => s.backToMap)
  const section = SECTION_BY_ID[sectionId]
  const c = CATEGORIES[section.category]
  const m = seat ? seatMetrics(section, seat.row, seat.num) : null
  return (
    <div className="pc">
      <div className="pc-head">
        <button className="icon-btn" onClick={backToMap} aria-label="Back to map">
          <IconBack />
        </button>
        <div className="pc-titles">
          <div className="pc-kicker">{section.tierName} · {sectionSeatCount(section).toLocaleString()} seats</div>
          <h2 className="pc-title">Section {section.label}</h2>
        </div>
        <div className="price-tag">
          <CategoryChip section={section} />
          <b>${c.price}</b>
        </div>
      </div>
      <div className="pc-body">
        <div className="step-label">Step 2 of 2 · Choose your exact seat</div>
        {seat && m && (
          <div className="picked">
            <div>
              <div className="picked-seat">Row {seat.row} · Seat {seat.num}</div>
              <div className="picked-sub">~{Math.round(m.toStage)} m from the stage</div>
            </div>
            <button className="btn-primary" onClick={preview}>
              <IconEye /> See my view
            </button>
          </div>
        )}
        <SeatGrid section={section} />
        <h3 className="h3">Where this is</h3>
        <MiniMap sectionId={section.id} seat={seat} />
      </div>
    </div>
  )
}

/* ------------------------------ Seat ------------------------------ */

export function SeatInfo() {
  const sectionId = useStore((s) => s.sectionId)!
  const seat = useStore((s) => s.seat)!
  const backToSection = useStore((s) => s.backToSection)
  const backToMap = useStore((s) => s.backToMap)
  const showToast = useStore((s) => s.showToast)
  const section = SECTION_BY_ID[sectionId]
  const c = CATEGORIES[section.category]
  const m = seatMetrics(section, seat.row, seat.num)

  return (
    <div className="pc">
      <div className="pc-head">
        <button className="icon-btn" onClick={backToSection} aria-label="Back to seat selection">
          <IconBack />
        </button>
        <div className="pc-titles">
          <div className="pc-kicker">Section {section.label} · {section.tierName}</div>
          <h2 className="pc-title">Row {seat.row} · Seat {seat.num}</h2>
        </div>
        <div className="price-tag">
          <CategoryChip section={section} />
          <b>${c.price}</b>
        </div>
      </div>
      <div className="pc-body">
        <div className="stats">
          <div className="stat">
            <IconRuler />
            <b>{Math.round(m.toStage)} m</b>
            <span>to main stage</span>
          </div>
          <div className="stat">
            <IconRuler />
            <b>{Math.round(m.toRunway)} m</b>
            <span>to runway end</span>
          </div>
          <div className="stat">
            <IconArrowUp />
            <b>{Math.round(m.height)} m</b>
            <span>above the floor</span>
          </div>
        </div>

        <div className="actions">
          <button className="action" onClick={backToSection}>
            <span><IconSeat /></span>Seats
          </button>
          <button className="action" onClick={backToMap}>
            <span><IconMap /></span>Map
          </button>
          <button className="action" onClick={() => { controls.yaw = 0; controls.pitch = 0; controls.zoom = 1 }}>
            <span><IconTarget /></span>Recenter
          </button>
          <button className="action" onClick={() => { controls.zoom = Math.min(5, controls.zoom * 1.6) }}>
            <span><IconZoomIn /></span>Zoom in
          </button>
          <button className="action" onClick={() => { controls.zoom = Math.max(1, controls.zoom / 1.6) }}>
            <span><IconZoomOut /></span>Zoom out
          </button>
        </div>

        <button
          className="btn-primary wide"
          onClick={() => showToast(`Section ${section.label}, Row ${seat.row}, Seat ${seat.num} held for you (demo – no payment taken)`)}
        >
          Select this seat · ${c.price}
        </button>

        <h3 className="h3">What to expect</h3>
        <ul className="tags">
          {m.tags.map((t) => (
            <li key={t.text} className={`tag ${t.tone}`}>{t.text}</li>
          ))}
        </ul>
        <div className="scale-note">
          <IconPerson />
          <p>
            A performer on the main stage will look about <b>{m.performerMm < 10 ? m.performerMm.toFixed(1) : Math.round(m.performerMm)} mm</b> tall,
            roughly the size of {sizeAnalogy(m.performerMm)} held at arm's length.
          </p>
        </div>

        <h3 className="h3">Where you are</h3>
        <MiniMap sectionId={section.id} seat={seat} />
        <p className="fine">Drag the view to look around. Pinch or scroll to zoom, like using binoculars.</p>
      </div>
    </div>
  )
}

function sizeAnalogy(mm: number) {
  if (mm > 30) return 'a matchbox'
  if (mm > 18) return 'a coin'
  if (mm > 10) return 'a fingernail'
  if (mm > 6) return 'a pea'
  if (mm > 3.5) return 'a grain of rice'
  return 'a sesame seed'
}
