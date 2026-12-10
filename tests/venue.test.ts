/**
 * Regression tests: lock in the venue model, seat data, metrics and app flow
 * so that refactors and performance work can't silently change what users see.
 */
import { describe, expect, it } from 'vitest'
import {
  CATEGORIES,
  SECTIONS,
  SECTION_BY_ID,
  defaultSeat,
  isTaken,
  sectionSeatCount,
  seatEye,
  seatPosition,
} from '../src/data/venue'
import { seatMetrics } from '../src/lib/metrics'
import { useStore } from '../src/store'
import { controls } from '../src/three/shared'

const round = (v: number[]) => v.map((n) => Math.round(n * 100) / 100)

describe('venue model', () => {
  it('has the expected sections per tier', () => {
    const byTier = SECTIONS.reduce<Record<string, number>>((acc, s) => ((acc[s.tier] = (acc[s.tier] ?? 0) + 1), acc), {})
    expect(byTier).toEqual({ floor: 24, lower: 26, middle: 28, upper: 32 })
    expect(SECTION_BY_ID['101']).toBeDefined()
    expect(SECTION_BY_ID['632']).toBeDefined()
    expect(SECTION_BY_ID['PA1']).toBeDefined()
    expect(SECTION_BY_ID['PB12']).toBeDefined()
  })

  it('keeps the same total capacity', () => {
    const total = SECTIONS.reduce((a, s) => a + sectionSeatCount(s), 0)
    expect(total).toMatchSnapshot()
  })

  it('keeps category assignment per section', () => {
    expect(Object.fromEntries(SECTIONS.map((s) => [s.id, s.category]))).toMatchSnapshot()
  })

  it('keeps the same prices', () => {
    expect(Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, v.price]))).toMatchSnapshot()
  })

  it('produces finite seat positions for every seat', () => {
    for (const s of SECTIONS) {
      s.rowSeats.forEach((n, ri) => {
        for (const num of [1, Math.ceil(n / 2), n]) {
          const p = seatPosition(s, ri + 1, num)
          expect(p.every(Number.isFinite)).toBe(true)
        }
      })
    }
  })

  it('keeps sample seat positions identical', () => {
    const samples = ['PA3', 'PB7', '101', '113', '126', '410', '616', '632'].map((id) => {
      const s = SECTION_BY_ID[id]
      const seat = defaultSeat(s)
      return { id, seat, pos: round(seatPosition(s, seat.row, seat.num)), eye: round(seatEye(s, seat.row, seat.num)) }
    })
    expect(samples).toMatchSnapshot()
  })

  it('keeps simulated availability stable', () => {
    let taken = 0
    let total = 0
    for (const s of SECTIONS) {
      s.rowSeats.forEach((n, ri) => {
        for (let num = 1; num <= n; num++) {
          total++
          if (isTaken(s.id, ri + 1, num)) taken++
        }
      })
    }
    expect({ taken, total }).toMatchSnapshot()
  })
})

describe('seat metrics', () => {
  it('keeps distances, heights and tags identical', () => {
    const out = ['PA3', '113', '616', '101', '632'].map((id) => {
      const s = SECTION_BY_ID[id]
      const seat = defaultSeat(s)
      const m = seatMetrics(s, seat.row, seat.num)
      return {
        id,
        toStage: Math.round(m.toStage),
        toRunway: Math.round(m.toRunway),
        height: Math.round(m.height),
        angle: Math.round(m.angle),
        performerMm: Math.round(m.performerMm * 10) / 10,
        tags: m.tags.map((t) => t.text),
      }
    })
    expect(out).toMatchSnapshot()
  })

  it('front-row floor seats are closer than far upper-tier seats', () => {
    const near = seatMetrics(SECTION_BY_ID['PA3'], 1, 1).toStage
    const far = seatMetrics(SECTION_BY_ID['616'], 26, 10).toStage
    expect(near).toBeLessThan(30)
    expect(far).toBeGreaterThan(150)
  })
})

describe('app flow', () => {
  it('map → section → seat view → back works', () => {
    const st = useStore.getState
    expect(st().mode).toBe('map')
    st().selectSection('612')
    expect(st().mode).toBe('section')
    expect(st().sectionId).toBe('612')
    expect(st().seat).toEqual(defaultSeat(SECTION_BY_ID['612']))
    st().chooseSeat(3, 4)
    expect(st().seat).toEqual({ row: 3, num: 4 })
    controls.yaw = 1
    controls.zoom = 3
    st().preview()
    expect(st().mode).toBe('seat')
    expect(controls.yaw).toBe(0)
    expect(controls.zoom).toBe(1)
    st().backToSection()
    expect(st().mode).toBe('section')
    st().backToMap()
    expect(st().mode).toBe('map')
    expect(st().sectionId).toBeNull()
  })

  it('ignores unknown sections', () => {
    useStore.getState().selectSection('nope')
    expect(useStore.getState().mode).toBe('map')
  })
})
