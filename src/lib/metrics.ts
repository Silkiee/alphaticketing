import { RUNWAY_END, STAGE, STAGE_FOCUS, seatEye, seatPosition, type Section, type Vec3 } from '../data/venue'

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

export interface SeatMetrics {
  toStage: number
  toRunway: number
  height: number
  /** horizontal angle away from straight-on, degrees (0 = dead centre) */
  angle: number
  /** how tall a 1.7 m performer appears held at arm's length (~60 cm), in mm */
  performerMm: number
  tags: { text: string; tone: 'good' | 'info' | 'warn' }[]
}

export function seatMetrics(section: Section, row: number, num: number): SeatMetrics {
  const eye = seatEye(section, row, num)
  const seat = seatPosition(section, row, num)
  const toStage = dist(eye, STAGE_FOCUS)
  const toRunway = dist(eye, RUNWAY_END)
  const dx = eye[0] - STAGE.x1
  const angle = (Math.atan2(Math.abs(eye[2]), dx) * 180) / Math.PI
  const height = Math.max(0, seat[1])
  const performerMm = (1.7 / toStage) * 600

  const tags: SeatMetrics['tags'] = []
  if (section.tier === 'floor') tags.push({ text: 'Floor level', tone: 'info' })
  else if (height > 30) tags.push({ text: 'High elevated view', tone: 'info' })
  else if (height > 12) tags.push({ text: 'Elevated view over the floor', tone: 'good' })
  else tags.push({ text: 'Low, close to the field', tone: 'good' })

  if (angle < 25) tags.push({ text: 'Straight-on view of the stage', tone: 'good' })
  else if (angle < 60) tags.push({ text: 'Angled view of the stage', tone: 'info' })
  else if (angle < 95) tags.push({ text: 'Side view of the stage', tone: 'warn' })
  else tags.push({ text: 'Extreme side angle – screens partly hidden', tone: 'warn' })

  if (toRunway < 22) tags.push({ text: 'Close to the runway', tone: 'good' })
  if (toStage > 120) tags.push({ text: 'Far – you will rely on the screens', tone: 'warn' })
  if (section.tier === 'upper') tags.push({ text: 'Steep rake', tone: 'info' })
  if (section.exposed) tags.push({ text: 'West zone – exposed to weather', tone: 'warn' })
  else if (section.tier !== 'floor') tags.push({ text: 'Sheltered under the roof', tone: 'good' })

  return { toStage, toRunway, height, angle, performerMm, tags }
}
