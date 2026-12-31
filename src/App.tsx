import { styled } from '@linaria/react'
import { useState, useEffect } from 'react'
import TopBar from './components/TopBar/TopBar'
import ChannelRack from './components/ChannelRack/ChannelRack'
import PianoRoll from './components/PianoRoll/PianoRoll'
import Mixer from './components/Mixer/Mixer'
import SoundBrowser from './components/SoundBrowser/SoundBrowser'
import { bindSelectedChannel, SOUND_WINDOWS } from './store/instruments'
import BrowserSidebar from './components/BrowserSidebar/BrowserSidebar'
import Playlist from './components/Playlist/Playlist'
import DraggableWindow from './components/DraggableWindow/DraggableWindow'
import { redo, undo, useStore } from './store/useStore'
import { useTransport } from './hooks/useTransport'
import { resumeAudio } from './audio/engine'
import { theme } from './styles/theme'
import { openSharedProject } from './store/shareProject'
import type { SharedProjectInfo } from './store/shareProject'
import { MOBILE_QUERY } from './styles/mobile'

const AppContainer = styled.div`
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: ${theme.bg};

  @media ${MOBILE_QUERY} {
    height: 100dvh;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  }
`

const MainArea = styled.div`
  isolation: isolate;
  display: flex;
  flex: 1;
  min-height: 0;
`

const ContentArea = styled.div`
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: visible;
`

const ProjectMessage = styled.div`
  display: grid;
  place-items: center;
  height: 100vh;
  background: ${theme.bg};
  color: #eee;
  font: 16px sans-serif;
`

const MobileTabs = styled.nav`
  flex: none;
  display: flex;
  gap: 4px;
  overflow-x: auto;
  padding: 4px;
  background: ${theme.panelBg};

  button {
    flex: 1 0 auto;
    min-height: 44px;
    padding: 0 12px;
    color: ${theme.textBright};
    background: ${theme.surface};
    border: 1px solid ${theme.panelBorder};
    border-radius: 4px;
    font: inherit;
  }

  button[aria-pressed='true'] {
    color: #111;
    background: ${theme.accent};
  }
`

const MobilePanel = styled.section`
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;

  [data-editor-tools] {
    flex-wrap: nowrap !important;
    overflow-x: auto;
  }

  [data-editor-tools] > * { flex-shrink: 0; }
  [data-editor-tools] button, [data-editor-tools] select { min-height: 40px; }
  input, select { font-size: 16px; }
`

const panels = [
  { id: 'playlist', title: 'Playlist', label: 'Playlist', Editor: Playlist },
  { id: 'channelRack', title: 'Channel Rack', label: 'Steps', Editor: ChannelRack },
  { id: 'pianoRoll', title: 'Piano Roll', label: 'Piano', Editor: PianoRoll },
  { id: 'mixer', title: 'Mixer', label: 'Mixer', Editor: Mixer },
] as const
type MobilePanelId = (typeof panels)[number]['id'] | (typeof SOUND_WINDOWS)[number]['id']

const projectRoute = /^\/project\/([1-9][0-9]*)(?:\/([^/]+))?\/?$/.exec(window.location.pathname)
const projectId = projectRoute?.[1]
let projectUsername: string | undefined
try {
  projectUsername = projectRoute?.[2] ? decodeURIComponent(projectRoute[2]) : undefined
} catch {
  projectUsername = projectRoute?.[2]
}

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches)
  const [mobilePanel, setMobilePanel] = useState<MobilePanelId>('playlist')
  const [projectStatus, setProjectStatus] = useState(projectId ? 'loading' : 'ready')
  const [sharedProject, setSharedProject] = useState<SharedProjectInfo | null>(null)
  const { getState, setState, subscribe } = useStore()
  const [, forceUpdate] = useState(0)

  useTransport()

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY)
    const update = () => setMobile(query.matches)
    query.addEventListener('change', update)
    update()
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (!mobile) return
    let targets = getState().soundBrowserTargets
    return subscribe((state) => {
      const updated = SOUND_WINDOWS.find(({ bank }) => state.soundBrowserTargets?.[bank] !== targets?.[bank])
      targets = state.soundBrowserTargets
      if (updated) setMobilePanel(updated.id)
    })
  }, [mobile, getState, subscribe])

  useEffect(() => {
    if (!projectId) return
    const controller = new AbortController()
    openSharedProject(projectId, controller.signal, projectUsername)
      .then(({ title, patch, info }) => {
        if (controller.signal.aborted) return
        setState(patch)
        setSharedProject(info)
        if (title) document.title = `${title} · beatbang`
        setProjectStatus('ready')
      })
      .catch(() => {
        if (!controller.signal.aborted) setProjectStatus('error')
      })
    return () => controller.abort()
  }, [setState])

  useEffect(() => {
    return subscribe(() => forceUpdate((n) => n + 1))
  }, [subscribe])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      const target = e.target as HTMLElement | null
      if (target?.closest('dialog[open]')) return
      const tag = target && target.tagName
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (target && target.isContentEditable)
      ) {
        return
      }
      if (tag === 'BUTTON' && target) target.blur()
      e.preventDefault()
      const s = getState()
      if (s.isPlaying) {
        s.setState({ isPlaying: false })
      } else {
        resumeAudio()
        s.setState({ isPlaying: true })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [getState])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
      const target = e.target as HTMLElement | null
      const tag = target && target.tagName
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (target && target.isContentEditable)
      ) {
        return
      }
      e.preventDefault()
      if (e.shiftKey) {
        redo()
      } else {
        undo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  if (projectStatus === 'loading') return <ProjectMessage>Loading project…</ProjectMessage>
  if (projectStatus === 'error') return <ProjectMessage>Could not load this project.</ProjectMessage>

  const openChannelPianoRoll = (channelId: number) => {
    getState().setState({ selectedChannelId: channelId })
    bindSelectedChannel(getState())
    if (mobile) {
      setMobilePanel('pianoRoll')
      return
    }
    const state = getState()
    const zIndex = state.maxZIndex + 1
    state.setState({
      windowVisibility: { ...state.windowVisibility, pianoRoll: true },
      windowLayout: { ...state.windowLayout, pianoRoll: { ...state.windowLayout.pianoRoll, zIndex } },
      maxZIndex: zIndex,
    })
  }

  return (
    <AppContainer>
      <TopBar mobile={mobile} sharedProject={sharedProject} />
      {mobile ? <>
        <MobileTabs aria-label="Editors">
          {[...panels, ...SOUND_WINDOWS].map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={mobilePanel === id} onClick={() => {
              if (id === 'pianoRoll') bindSelectedChannel(getState())
              setMobilePanel(id)
            }}>{label}</button>
          ))}
        </MobileTabs>
        <MobilePanel aria-label={([...panels, ...SOUND_WINDOWS].find(({ id }) => id === mobilePanel))?.title}>
          {mobilePanel === 'playlist' && <Playlist mobile onOpenPattern={() => setMobilePanel('pianoRoll')} />}
          {mobilePanel === 'channelRack' && <ChannelRack onOpenPianoRoll={openChannelPianoRoll} />}
          {mobilePanel === 'pianoRoll' && <PianoRoll />}
          {mobilePanel === 'mixer' && <Mixer />}
          {SOUND_WINDOWS.map(({ id, bank }) => mobilePanel === id && <SoundBrowser key={id} bank={bank} />)}
        </MobilePanel>
      </> : <MainArea>
        <BrowserSidebar
          open={sidebarOpen}
          onToggle={() => setSidebarOpen((o) => !o)}
        />
        <ContentArea>
          {getState().windowVisibility.channelRack && (
            <DraggableWindow id="channelRack" title="Channel Rack">
              <ChannelRack onOpenPianoRoll={openChannelPianoRoll} />
            </DraggableWindow>
          )}
          {getState().windowVisibility.pianoRoll && (
            <DraggableWindow id="pianoRoll" title="Piano Roll">
              <PianoRoll />
            </DraggableWindow>
          )}
          {getState().windowVisibility.playlist && (
            <DraggableWindow id="playlist" title="Playlist">
              <Playlist />
            </DraggableWindow>
          )}
          {getState().windowVisibility.mixer && (
            <DraggableWindow id="mixer" title="Mixer">
              <Mixer />
            </DraggableWindow>
          )}
          {SOUND_WINDOWS.map((window) => getState().windowVisibility[window.id] && (
            <DraggableWindow key={window.id} id={window.id} title={window.title}>
              <SoundBrowser bank={window.bank} />
            </DraggableWindow>
          ))}
        </ContentArea>
      </MainArea>}
    </AppContainer>
  )
}

export default App
