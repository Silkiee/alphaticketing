const base = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

export const IconBack = () => (
  <svg {...base}><path d="M15 18l-6-6 6-6" /></svg>
)
export const IconMap = () => (
  <svg {...base}><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" /><path d="M9 4v14M15 6v14" /></svg>
)
export const IconSeat = () => (
  <svg {...base}><path d="M6 11V6a2 2 0 012-2h8a2 2 0 012 2v5" /><path d="M4 11h16v4H4zM6 15v5M18 15v5" /></svg>
)
export const IconTarget = () => (
  <svg {...base}><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
)
export const IconZoomIn = () => (
  <svg {...base}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2M11 8.5v5M8.5 11h5" /></svg>
)
export const IconZoomOut = () => (
  <svg {...base}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2M8.5 11h5" /></svg>
)
export const IconEye = () => (
  <svg {...base}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
)
export const IconRuler = () => (
  <svg {...base}><path d="M3 17L17 3l4 4L7 21z" /><path d="M7 13l2 2M10 10l2 2M13 7l2 2" /></svg>
)
export const IconArrowUp = () => (
  <svg {...base}><path d="M12 19V5M6 11l6-6 6 6" /></svg>
)
export const IconPerson = () => (
  <svg {...base}><circle cx="12" cy="6" r="2.5" /><path d="M12 9v7M8 21l4-5 4 5M7 12h10" /></svg>
)
