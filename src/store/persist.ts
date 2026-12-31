import type { AppState, StoreState } from './types'

const STORAGE_KEY = 'daw-ai:project:v1'
const WINDOW_LAYOUT_KEY = 'daw-ai:window-layout:v1'
const isSharedProject = () => /^\/project\//.test(window.location.pathname)

export const PERSIST_KEYS = [
  'bpm',
  'swing',
  'currentPattern',
  'patternMode',
  'metronome',
  'patterns',
  'channels',
  'returnTracks',
  'playlistClips',
  'playlistLength',
  'audioClips',
  'pianoPreset',
  'masterVolume',
] as const

type PersistKey = (typeof PERSIST_KEYS)[number]

export function loadPersisted(): Record<string, unknown> | null {
  if (isSharedProject()) return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export function loadWindowLayout(): unknown {
  try {
    const raw = window.localStorage.getItem(WINDOW_LAYOUT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

let persistTimer: ReturnType<typeof setTimeout> | null = null
let layoutTimer: ReturnType<typeof setTimeout> | null = null
let lastLayout: AppState['windowLayout'] | null = null

export function schedulePersist(state: StoreState): void {
  if (state.windowLayout !== lastLayout) {
    lastLayout = state.windowLayout
    if (layoutTimer) clearTimeout(layoutTimer)
    layoutTimer = setTimeout(() => {
      try {
        window.localStorage.setItem(WINDOW_LAYOUT_KEY, JSON.stringify(state.windowLayout))
      } catch {
        // The window stays usable when browser storage is unavailable.
      }
    }, 300)
  }
  if (isSharedProject()) return
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    try {
      const data: Record<string, unknown> = { version: 1 }
      for (const key of PERSIST_KEYS) data[key] = state[key]
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      return null
    }
    return null
  }, 300)
}

export function serializeProject(state: StoreState): Record<string, unknown> {
  const data: Record<string, unknown> = { version: 1 }
  for (const key of PERSIST_KEYS) data[key] = state[key]
  return data
}

export function exportProject(state: StoreState): void {
  const data = serializeProject(state)
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `daw-project-${Date.now()}.json`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function importProject(file: File): Promise<Partial<AppState>> {
  return file.text().then((text) => {
    return projectPatch(JSON.parse(text))
  })
}

export function projectPatch(data: unknown): Partial<AppState> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid project data')
  }
  const values = data as Record<string, unknown>
  const patch: Record<string, unknown> = {}
  for (const key of PERSIST_KEYS) {
    if (values[key] !== undefined) patch[key] = values[key]
  }
  if (!Object.keys(patch).length) throw new Error('Project is empty')
  return { ...patch, selectedChannelId: undefined } as Partial<AppState>
}

export type { PersistKey }
