import { styled } from '@linaria/react'
import { useState, useEffect } from 'react'
import TopBar from './components/TopBar/TopBar'
import ChannelRack from './components/ChannelRack/ChannelRack'
import PianoRoll from './components/PianoRoll/PianoRoll'
import Mixer from './components/Mixer/Mixer'
import SoundBrowser from './components/SoundBrowser/SoundBrowser'
import { SOUND_WINDOWS } from './store/instruments'
import BrowserSidebar from './components/BrowserSidebar/BrowserSidebar'
import Playlist from './components/Playlist/Playlist'
import DraggableWindow from './components/DraggableWindow/DraggableWindow'
import { redo, undo, useStore } from './store/useStore'
import { useTransport } from './hooks/useTransport'
import { resumeAudio } from './audio/engine'
import { theme } from './styles/theme'
import { openSharedProject } from './store/shareProject'

const AppContainer = styled.div`
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: ${theme.bg};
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
  overflow: hidden;
`

const ProjectMessage = styled.div`
  display: grid;
  place-items: center;
  height: 100vh;
  background: ${theme.bg};
  color: #eee;
  font: 16px sans-serif;
`

const projectId = /^\/project\/([1-9][0-9]*)\/?$/.exec(window.location.pathname)?.[1]

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [projectStatus, setProjectStatus] = useState(projectId ? 'loading' : 'ready')
  const { getState, setState, subscribe } = useStore()
  const [, forceUpdate] = useState(0)

  useTransport()

  useEffect(() => {
    if (!projectId) return
    const controller = new AbortController()
    openSharedProject(projectId, controller.signal)
      .then(({ title, patch }) => {
        if (controller.signal.aborted) return
        setState(patch)
        if (title) document.title = `${title} · DAW`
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

  return (
    <AppContainer>
      <TopBar />
      <MainArea>
        <BrowserSidebar
          open={sidebarOpen}
          onToggle={() => setSidebarOpen((o) => !o)}
        />
        <ContentArea>
          {getState().windowVisibility.channelRack && (
            <DraggableWindow id="channelRack" title="Channel Rack">
              <ChannelRack />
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
      </MainArea>
    </AppContainer>
  )
}

export default App
