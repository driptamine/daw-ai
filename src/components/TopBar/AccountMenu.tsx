import { styled } from '@linaria/react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { theme } from '../../styles/theme'
import { getAuthSession, logout, setAuthSession, subscribeAuthSession, validateAuthSession } from '../../store/authSession'
import { signInWithGoogle } from '../../store/shareProject'
import GoogleSignIn from './GoogleSignIn'

const Wrapper = styled.div`
  position: relative;
  flex-shrink: 0;
`

const AvatarButton = styled.button`
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  overflow: hidden;
  border-radius: 50%;
  border: 2px solid ${theme.accent};
  background: ${theme.surfaceRaised};
  color: ${theme.textBright};
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;

  img { width: 100%; height: 100%; object-fit: cover; }
  &:focus-visible { outline: 2px solid ${theme.textBright}; outline-offset: 2px; }
`

const Dropdown = styled.div`
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 100;
  width: 240px;
  padding: 12px;
  border: 1px solid ${theme.panelBorder};
  border-radius: 6px;
  background: ${theme.surface};
  color: ${theme.text};
  box-shadow: 0 10px 26px #0009;

  strong, small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  strong { color: ${theme.textBright}; }
  small { margin-top: 3px; color: ${theme.textDim}; }
  button { cursor: pointer; }
`

const LogoutButton = styled.button`
  display: block;
  width: 100%;
  margin-top: 12px;
  padding: 8px 10px;
  text-align: left;
  color: ${theme.textBright};
  background: ${theme.panelBg};
  border: 1px solid ${theme.panelBorder};
  border-radius: 4px;

  &:hover, &:focus-visible { background: ${theme.surfaceRaised}; border-color: ${theme.accent}; }
`

function avatarSource(value?: string) {
  if (!value) return null
  try {
    const url = new URL(value, 'https://api.litloop.org')
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export default function AccountMenu({ mobile = false }: { mobile?: boolean }) {
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSession)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [imageFailed, setImageFailed] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const name = session?.user.full_name?.trim() || session?.user.username || 'Account'
  const image = avatarSource(session?.user.avatar)

  useEffect(() => { void validateAuthSession() }, [])
  useEffect(() => { setImageFailed(false) }, [image])
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const onGoogleCredential = useCallback((credential: string) => {
    setBusy(true)
    setError('')
    void signInWithGoogle(credential).then((signedIn) => {
      setAuthSession(signedIn)
      setOpen(false)
    }).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : 'Sign in failed.')
    }).finally(() => setBusy(false))
  }, [])

  return <Wrapper ref={wrapper} style={mobile ? { marginLeft: 'auto' } : undefined}>
    <AvatarButton ref={button} type="button" aria-label={session ? `Account: ${name}` : 'Account'}
      aria-expanded={open} aria-controls={open ? 'account-dropdown' : undefined}
      onClick={() => setOpen((value) => !value)}>
      {session && image && !imageFailed ? <img src={image} alt="" onError={() => setImageFailed(true)} />
        : session ? name.charAt(0).toUpperCase() : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="2" />
          <path d="M4 21c0-4 3-7 8-7s8 3 8 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>}
    </AvatarButton>
    {open && <Dropdown id="account-dropdown">
      {session ? <>
        <strong>{name}</strong>
        {session.user.email && <small>{session.user.email}</small>}
        <LogoutButton type="button" onClick={() => { setOpen(false); void logout() }}>Logout</LogoutButton>
      </> : <>
        <strong>Sign in</strong>
        <div style={{ marginTop: 10, opacity: busy ? 0.5 : 1, pointerEvents: busy ? 'none' : 'auto' }}>
          <GoogleSignIn onCredential={onGoogleCredential} />
        </div>
        {error && <small role="alert" style={{ color: theme.red }}>{error}</small>}
      </>}
    </Dropdown>}
  </Wrapper>
}
