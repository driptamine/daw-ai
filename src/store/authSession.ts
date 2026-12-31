export interface AuthUser {
  id: number
  username: string
  full_name?: string
  email?: string
  avatar?: string
}

export interface AuthSession {
  access: string
  user: AuthUser
}

const STORAGE_KEY = 'beatbang:auth-session:v1'
const listeners = new Set<() => void>()

function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== 'object') return false
  const user = value as Partial<AuthUser>
  return Number.isSafeInteger(user.id) && typeof user.username === 'string'
}

function readSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<AuthSession>
    return typeof value.access === 'string' && isAuthUser(value.user) ? value as AuthSession : null
  } catch {
    return null
  }
}

let current = readSession()

export const getAuthSession = () => current

export function subscribeAuthSession(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function setAuthSession(session: AuthSession | null) {
  current = session
  try {
    if (session) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // The current tab still keeps the session when browser storage is unavailable.
  }
  listeners.forEach((listener) => listener())
}

export async function validateAuthSession() {
  const session = current
  if (!session) return
  try {
    const response = await fetch('/api/users/me', { headers: { Authorization: `Bearer ${session.access}` } })
    if (current?.access !== session.access) return
    if (response.status === 401 || response.status === 403) {
      setAuthSession(null)
    } else if (response.ok) {
      const user = await response.json() as unknown
      if (current?.access === session.access && isAuthUser(user)) setAuthSession({ access: session.access, user })
    }
  } catch {
    // A temporary network error should not sign the user out.
  }
}

export async function logout() {
  const session = current
  setAuthSession(null)
  if (!session) return
  try {
    await fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${session.access}` } })
  } catch {
    // The local session has already been cleared.
  }
}
