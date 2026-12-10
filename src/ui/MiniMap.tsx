import { useMemo } from 'react'
import { CATEGORIES, SECTIONS, SECTION_BY_ID, STAGE, RUNWAY, TBAR, seatPosition } from '../data/venue'

/** Small top-down overview: where am I in the stadium? */
export function MiniMap({ sectionId, seat }: { sectionId: string; seat?: { row: number; num: number } | null }) {
  const paths = useMemo(
    () => SECTIONS.map((s) => ({ id: s.id, d: 'M' + s.outline.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join('L') + 'Z', color: CATEGORIES[s.category].color })),
    [],
  )
  const s = SECTION_BY_ID[sectionId]
  const p = seat ? seatPosition(s, seat.row, seat.num) : null
  return (
    <svg className="minimap" viewBox="-152 -136 304 272" role="img" aria-label={`Location of section ${s.label} in the stadium`}>
      {paths.map((pt) => (
        <path key={pt.id} d={pt.d} fill={pt.id === sectionId ? pt.color : '#e4e5ea'} stroke={pt.id === sectionId ? '#1d1726' : 'none'} strokeWidth={pt.id === sectionId ? 1.2 : 0} />
      ))}
      <rect x={STAGE.x0} y={STAGE.z0} width={STAGE.x1 - STAGE.x0} height={STAGE.z1 - STAGE.z0} fill="#1d1726" rx={1} />
      <rect x={RUNWAY.x0} y={-RUNWAY.halfWidth} width={RUNWAY.x1 - RUNWAY.x0} height={RUNWAY.halfWidth * 2} fill="#1d1726" />
      <rect x={TBAR.x0} y={TBAR.z0} width={TBAR.x1 - TBAR.x0} height={TBAR.z1 - TBAR.z0} fill="#1d1726" />
      <text x={(STAGE.x0 + STAGE.x1) / 2} y={0} fill="#fff" fontSize="6" textAnchor="middle" dominantBaseline="middle" transform={`rotate(-90 ${(STAGE.x0 + STAGE.x1) / 2} 0)`} fontWeight="700" letterSpacing="1">STAGE</text>
      {p && (
        <g>
          <line x1={p[0]} y1={p[2]} x2={-52} y2={0} stroke="#6d3cf0" strokeWidth={1.4} strokeDasharray="4 3" />
          <circle cx={p[0]} cy={p[2]} r={5} fill="#6d3cf0" stroke="#fff" strokeWidth={2} />
        </g>
      )}
    </svg>
  )
}
