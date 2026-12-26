import { styled } from '@linaria/react'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { publishProject, signIn } from '../../store/shareProject'
import type { StoreState } from '../../store/types'
import { theme } from '../../styles/theme'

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
`

export default function ShareProject({ getState, onClose }: {
  getState: () => StoreState
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const linkField = useRef<HTMLInputElement>(null)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const title = String(fields.get('title')).trim() || 'Untitled project'
      const token = await signIn(String(fields.get('login')).trim(), String(fields.get('password')))
      setLink(await publishProject(getState(), title, token))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the project.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog ref={(element) => { if (element && !element.open) element.showModal() }}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}
      aria-labelledby="share-project-title">
      <h2 id="share-project-title">{link ? 'Project saved' : 'Save and share project'}</h2>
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
            <button type="button" onClick={onClose}>Close</button>
          </footer>
        </form>
      ) : (
        <form onSubmit={save}>
          <label>Project title<input name="title" maxLength={200} defaultValue={document.title.match(/^(.*) · DAW$/)?.[1]} /></label>
          <label>LitLoop email or username<input name="login" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          <p>Anyone with the link can open this snapshot.</p>
          {error && <p role="alert">{error}</p>}
          <footer>
            <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save project'}</button>
            <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
          </footer>
        </form>
      )}
    </Dialog>
  )
}
