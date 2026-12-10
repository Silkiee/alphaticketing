import { create } from 'zustand'
import { SECTION_BY_ID, defaultSeat } from './data/venue'
import { controls } from './three/shared'

export type Mode = 'map' | 'section' | 'seat'

interface State {
  mode: Mode
  sectionId: string | null
  seat: { row: number; num: number } | null
  hovered: string | null
  /** pixels of the screen covered by the mobile bottom sheet (0 on desktop) */
  sheetHeight: number
  toast: string | null
  selectSection: (id: string) => void
  chooseSeat: (row: number, num: number) => void
  preview: () => void
  backToSection: () => void
  backToMap: () => void
  setHovered: (id: string | null) => void
  setSheetHeight: (h: number) => void
  showToast: (msg: string) => void
}

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__store = () => useStore
let toastTimer: ReturnType<typeof setTimeout> | undefined

export const useStore = create<State>((set, get) => ({
  mode: 'map',
  sectionId: null,
  seat: null,
  hovered: null,
  sheetHeight: 0,
  toast: null,
  selectSection: (id) => {
    const s = SECTION_BY_ID[id]
    if (!s) return
    set({ mode: 'section', sectionId: id, seat: defaultSeat(s), hovered: null })
  },
  chooseSeat: (row, num) => set({ seat: { row, num } }),
  preview: () => {
    if (!get().seat) return
    controls.yaw = 0
    controls.pitch = 0
    controls.zoom = 1
    set({ mode: 'seat' })
  },
  backToSection: () => set({ mode: 'section' }),
  backToMap: () => set({ mode: 'map', sectionId: null, seat: null }),
  setHovered: (id) => set({ hovered: id }),
  setSheetHeight: (h) => set({ sheetHeight: h }),
  showToast: (msg) => {
    clearTimeout(toastTimer)
    set({ toast: msg })
    toastTimer = setTimeout(() => set({ toast: null }), 3200)
  },
}))
