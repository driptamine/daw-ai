import { loadAudioFile, saveAudioFile } from '../audio/assets'
import { projectPatch, serializeProject } from './persist'
import type { StoreState } from './types'
import type { AuthSession } from './authSession'

export interface SharedProjectInfo {
  id: number
  ownerId: number
  forkedFrom?: number
  forkUsername?: string
}

export interface SaveProjectOptions {
  updateId?: number
  forkedFrom?: number
  forkUsername?: string
}

function positiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

async function api(path: string, init?: RequestInit) {
  const response = await fetch(`/api${path}`, init)
  if (!response.ok) {
    if (response.status === 404) throw new Error('Project service or project not found.')
    const body = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(body?.error || `Request failed (${response.status}).`)
  }
  return response.json()
}

export async function signIn(login: string, password: string): Promise<AuthSession> {
  return signInWith('/users/signin', { email_or_username: login, password })
}

export async function signInWithGoogle(credential: string): Promise<AuthSession> {
  return signInWith('/users/token', { id_token: credential })
}

async function signInWith(path: string, credentials: Record<string, string>): Promise<AuthSession> {
  const session = await api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  }) as Partial<AuthSession>
  if (!session.access || !session.user?.username) throw new Error('Could not sign in to LitLoop.')
  return session as AuthSession
}

function asDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export async function publishProject(state: StoreState, title: string, token: string, options: SaveProjectOptions = {}) {
  const data = serializeProject(state)
  const audioAssets: Record<string, string> = Object.create(null)
  let audioBytes = 0
  for (const clip of state.audioClips) {
    if (audioAssets[clip.assetId]) continue
    const blob = await loadAudioFile(clip.assetId)
    if (!blob) throw new Error(`Missing audio file: ${clip.name}`)
    audioBytes += blob.size
    if (audioBytes >= 3 * 1024 * 1024) throw new Error('Audio files exceed the project size limit.')
    audioAssets[clip.assetId] = await asDataURL(blob)
  }
  const body = JSON.stringify({ title,
    ...(options.forkedFrom && !options.updateId ? { fork_of_id: options.forkedFrom } : {}),
    data: { ...data, audioAssets,
      ...(options.forkedFrom ? { forkedFrom: options.forkedFrom } : {}),
      ...(options.forkUsername ? { forkUsername: options.forkUsername } : {}),
    } })
  if (new Blob([body]).size > 4 * 1024 * 1024) throw new Error('Project exceeds the 4 MB limit.')
  const project = await api(options.updateId ? `/project/${options.updateId}` : '/project', {
    method: options.updateId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body,
  }) as { id?: number; fork_of_id?: number; fork_slug?: string }
  if (!positiveId(project.id)) throw new Error('Invalid project link.')
  const forkOf = positiveId(project.fork_of_id) ? project.fork_of_id : options.forkedFrom
  const username = project.fork_slug || options.forkUsername
  if (forkOf && username) return new URL(`/project/${forkOf}/${encodeURIComponent(username)}`, window.location.origin).href
  return new URL(`/project/${project.id}`, window.location.origin).href
}

export async function openSharedProject(id: string, signal: AbortSignal, username?: string) {
  const path = `/project/${id}${username ? `/${encodeURIComponent(username)}` : ''}`
  const project = await api(path, { signal }) as { id?: number; owner_id?: number; fork_of_id?: number; fork_slug?: string; title?: string; data?: unknown }
  const patch = projectPatch(project.data)
  const { audioAssets } = project.data as { audioAssets?: Record<string, unknown> }
  const restored = new Map<string, string>()
  // Use new local IDs so a shared project cannot overwrite another project's audio.
  const audioClips = []
  for (const clip of patch.audioClips ?? []) {
    signal.throwIfAborted()
    let localId = restored.get(clip.assetId)
    if (!localId) {
      const value = audioAssets?.[clip.assetId]
      if (typeof value !== 'string' || !/^data:[^,]*;base64,/.test(value)) {
        throw new Error(`Missing shared audio file: ${clip.name}`)
      }
      const blob = await fetch(value, { signal }).then((response) => response.blob())
      localId = crypto.randomUUID()
      await saveAudioFile(localId, new File([blob], clip.name, { type: blob.type }))
      restored.set(clip.assetId, localId)
    }
    audioClips.push({ ...clip, assetId: localId })
  }
  const forkedFrom = (project.data as { forkedFrom?: unknown }).forkedFrom
  const forkUsername = (project.data as { forkUsername?: unknown }).forkUsername
  return { title: project.title, patch: { ...patch, audioClips }, info: {
    id: positiveId(project.id) ? project.id : Number(id),
    ownerId: positiveId(project.owner_id) ? project.owner_id : 0,
    forkedFrom: positiveId(project.fork_of_id) ? project.fork_of_id : positiveId(forkedFrom) ? forkedFrom : undefined,
    forkUsername: project.fork_slug || (typeof forkUsername === 'string' ? forkUsername : undefined),
  } satisfies SharedProjectInfo }
}
