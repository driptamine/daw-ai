import { styled } from '@linaria/react'
import { useCallback, useRef, useState, useSyncExternalStore } from 'react'
import type { FormEvent } from 'react'
import { publishProject, signIn, signInWithGoogle } from '../../store/shareProject'
import type { SharedProjectInfo } from '../../store/shareProject'
import type { StoreState } from '../../store/types'
import { theme } from '../../styles/theme'
import GoogleSignIn from './GoogleSignIn'
import { MOBILE_QUERY } from '../../styles/mobile'
import { getAuthSession, setAuthSession, subscribeAuthSession } from '../../store/authSession'
import type { AuthSession } from '../../store/authSession'

const Dialog = styled.dialog`
  width: min(420px, 90vw);
  padding: 20px;
  color: ${theme.text};
  background: ${theme.surface};
  border: 1px solid ${theme.panelBorder};
  border-radius: 6px;
  &::backdrop { background: #0009; }
  form, label { display: grid; gap: 6px; }
  form { gap: 12px; }
  input { width: 100%; padding: 6px; }
  footer { display: flex; gap: 8px; }
  a { color: ${theme.accentBright}; align-self: center; }

  @media ${MOBILE_QUERY} {
    max-height: 90dvh;
    margin: auto;
    overflow: auto;
    input { min-height: 44px; font-size: 16px; }
    button { min-height: 44px; }
  }
`

export default function ShareProject({ getState, sharedProject, onClose }: {
  getState: () => StoreState
  sharedProject: SharedProjectInfo | null
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [savedMode, setSavedMode] = useState<'new' | 'copy' | 'updated'>('new')
  const linkField = useRef<HTMLInputElement>(null)
  const titleField = useRef<HTMLInputElement>(null)
  const saving = useRef(false)
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSession)
  const ownCopy = !!(sharedProject?.forkedFrom && session?.user.id === sharedProject.ownerId)

  const save = useCallback(async (authenticate?: () => Promise<AuthSession>) => {
    if (saving.current) return
    saving.current = true
    const title = titleField.current?.value.trim() || 'Untitled project'
    setBusy(true)
    setError('')
    try {
      const active = getAuthSession()
      const signedIn = active ?? await authenticate?.()
      if (!signedIn) throw new Error('Sign in to save the project.')
      if (!active) setAuthSession(signedIn)
      const updateId = sharedProject?.forkedFrom && sharedProject.ownerId === signedIn.user.id ? sharedProject.id : undefined
      setLink(await publishProject(getState(), title, signedIn.access, {
        updateId,
        forkedFrom: sharedProject?.forkedFrom ?? sharedProject?.id,
        forkUsername: updateId ? sharedProject?.forkUsername : signedIn.user.username,
      }))
      setSavedMode(updateId ? 'updated' : sharedProject ? 'copy' : 'new')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the project.')
    } finally {
      saving.current = false
      setBusy(false)
    }
  }, [getState, sharedProject])

  const useGoogleCredential = useCallback((credential: string) => {
    void save(() => signInWithGoogle(credential))
  }, [save])

  function saveWithPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (getAuthSession()) {
      void save()
      return
    }
    const fields = new FormData(event.currentTarget)
    void save(() => signIn(String(fields.get('login')).trim(), String(fields.get('password'))))
  }

  return (
    <Dialog ref={(element) => { if (element && !element.open) element.showModal() }}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}
      aria-labelledby="share-project-title">
      <h2 id="share-project-title">{link ? savedMode === 'updated' ? 'Changes saved' : savedMode === 'copy' ? 'Copy saved' : 'Project saved'
        : sharedProject ? ownCopy ? 'Save your copy' : 'Save a copy' : 'Save and share project'}</h2>
      {link ? (
        <form onSubmit={(event) => event.preventDefault()}>
          <label>Share link<input ref={linkField} readOnly value={link} onFocus={(event) => event.target.select()} /></label>
          <footer>
            <button type="button" onClick={async () => {
              try {
                await navigator.clipboard.writeText(link)
                setCopied(true)
              } catch {
                linkField.current?.focus()
                linkField.current?.select()
              }
            }}>{copied ? 'Copied' : 'Copy link'}</button>
            {savedMode !== 'updated' && <a href={link}>{savedMode === 'copy' ? 'Open your copy' : 'Open project'}</a>}
            <button type="button" onClick={onClose}>Close</button>
          </footer>
        </form>
      ) : (
        <form onSubmit={saveWithPassword}>
          <label>Project title<input ref={titleField} name="title" maxLength={200} defaultValue={document.title.match(/^(.*) · beatbang$/)?.[1]} /></label>
          {sharedProject && <p>{ownCopy
            ? `Changes will be saved to your copy #${sharedProject.id}. The original project #${sharedProject.forkedFrom} stays unchanged.`
            : `This creates your own project link. Project #${sharedProject.id} stays unchanged.`}</p>}
          {session ? <p>Signed in as {session.user.full_name || session.user.username}</p> : <>
            <p>Sign in to save a snapshot anyone with the link can open.</p>
            <div hidden={busy}><GoogleSignIn onCredential={useGoogleCredential} /></div>
            <label>LitLoop email or username<input name="login" autoComplete="username" required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          </>}
          {error && <p role="alert">{error}</p>}
          <footer>
            <button type="submit" disabled={busy}>{busy ? 'Saving…' : sharedProject ? ownCopy ? 'Save changes' : 'Save a copy' : 'Save project'}</button>
            <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
          </footer>
        </form>
      )}
    </Dialog>
  )
}
