import { useEffect, useRef, useState } from 'react'

interface GoogleIdentity {
  initialize(config: {
    client_id: string
    ux_mode: 'popup'
    callback: (response: { credential?: string }) => void
  }): void
  renderButton(container: HTMLElement, options: { theme: 'outline'; size: 'large' }): void
}

function getIdentity() {
  return (window as Window & { google?: { accounts?: { id?: GoogleIdentity } } }).google?.accounts?.id
}

let scriptLoad: Promise<GoogleIdentity> | undefined

function loadIdentity(): Promise<GoogleIdentity> {
  const existing = getIdentity()
  if (existing) return Promise.resolve(existing)
  scriptLoad ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => {
      const identity = getIdentity()
      if (identity) resolve(identity)
      else reject(new Error('Google sign-in did not load.'))
    }
    script.onerror = () => reject(new Error('Google sign-in did not load.'))
    document.head.append(script)
  }).catch((error: unknown) => {
    scriptLoad = undefined
    throw error
  })
  return scriptLoad
}

export default function GoogleSignIn({ onCredential }: { onCredential: (credential: string) => void }) {
  const button = useRef<HTMLDivElement>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const container = button.current
    if (!container) return
    async function setup(container: HTMLElement) {
      const response = await fetch('/api/users/google/config', { signal: controller.signal })
      if (!response.ok) throw new Error('Google sign-in is unavailable.')
      const config = await response.json() as { client_id?: string }
      if (!config.client_id) throw new Error('Missing Google client ID.')
      const identity = await loadIdentity()
      if (controller.signal.aborted) return
      identity.initialize({
        client_id: config.client_id,
        ux_mode: 'popup',
        callback: ({ credential }) => {
          if (!controller.signal.aborted && credential) onCredential(credential)
        },
      })
      identity.renderButton(container, { theme: 'outline', size: 'large' })
    }
    void setup(container).catch(() => {
      if (!controller.signal.aborted) setUnavailable(true)
    })
    return () => {
      controller.abort()
      container.replaceChildren()
    }
  }, [onCredential])

  return unavailable ? <p role="status">Google sign-in is unavailable.</p> : <div ref={button} />
}
