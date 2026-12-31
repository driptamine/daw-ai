import { useRef, useLayoutEffect, useCallback } from 'react'
import type { CSSProperties, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { styled } from '@linaria/react'
import { theme, fontSize } from '../../styles/theme'
import { useStore } from '../../store/useStore'

interface DraggableWindowProps {
  id: string
  title: ReactNode
  actions?: ReactNode
  children?: ReactNode
  onActivate?: () => void
}

type ResizeMode = 'top' | 'right' | 'bottom' | 'left' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

const resizeHandles: { mode: ResizeMode; style: CSSProperties }[] = [
  { mode: 'top', style: { top: 0, left: 16, right: 16, height: 10, cursor: 'ns-resize' } },
  { mode: 'right', style: { top: 16, right: 0, bottom: 16, width: 10, cursor: 'ew-resize' } },
  { mode: 'bottom', style: { bottom: 0, left: 16, right: 16, height: 10, cursor: 'ns-resize' } },
  { mode: 'left', style: { top: 16, left: 0, bottom: 16, width: 10, cursor: 'ew-resize' } },
  { mode: 'top-left', style: { top: 0, left: 0, width: 16, height: 16, cursor: 'nwse-resize' } },
  { mode: 'top-right', style: { top: 0, right: 0, width: 16, height: 16, cursor: 'nesw-resize' } },
  { mode: 'bottom-left', style: { bottom: 0, left: 0, width: 16, height: 16, cursor: 'nesw-resize' } },
  { mode: 'bottom-right', style: { bottom: 0, right: 0, width: 16, height: 16, cursor: 'nwse-resize' } },
]

interface Point {
  x: number
  y: number
}

const WinBtn = styled.button`
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${theme.surface};
  border: 1px solid ${theme.panelBorder};
  border-radius: 0;
  color: ${theme.text};
  cursor: pointer;
  font-size: 11px;
  line-height: 1;
  padding: 0;
  flex-shrink: 0;

  &:hover {
    background: ${theme.surfaceRaised};
    border-color: ${theme.accent};
  }

  &:active {
    transform: scale(0.94);
  }
`

export default function DraggableWindow({ id, title, actions, children, onActivate }: DraggableWindowProps) {
  const { getState, setState } = useStore()
  const elRef = useRef<HTMLDivElement | null>(null)
  const posRef = useRef<Point | null>(null)
  const layout = getState().windowLayout[id]

  const maximized = layout?.maximized ?? false

  const syncMaximizedSize = useCallback(() => {
    const el = elRef.current
    const parent = el?.parentElement
    const state = getState()
    const win = state.windowLayout[id]
    if (!el || !parent || !win?.maximized || !parent.clientWidth || !parent.clientHeight) return
    const width = parent.clientWidth
    const height = parent.clientHeight
    if (win.x === 0 && win.y === 0 && win.width === width && win.height === height && win.restoreRect) return
    const restoreRect = win.restoreRect ?? { x: win.x, y: win.y, width: win.width, height: win.height }
    el.style.width = `${width}px`
    el.style.height = `${height}px`
    el.style.transform = 'translate(0px, 0px)'
    posRef.current = { x: 0, y: 0 }
    setState({ windowLayout: { ...state.windowLayout, [id]: { ...win, x: 0, y: 0, width, height, restoreRect } } })
  }, [getState, id, setState])

  useLayoutEffect(() => {
    const parent = elRef.current?.parentElement
    if (!parent) return
    syncMaximizedSize()
    const observer = new ResizeObserver(syncMaximizedSize)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [syncMaximizedSize])

  useLayoutEffect(() => {
    const el = elRef.current
    const win = getState().windowLayout[id]
    if (!el || !win) return
    const parent = el.parentElement
    const width = win.maximized && parent ? parent.clientWidth : win.width
    const height = win.maximized && parent ? parent.clientHeight : win.height
    const x = win.maximized ? 0 : win.x
    const y = win.maximized ? 0 : win.y
    el.style.position = 'absolute'
    el.style.left = '0px'
    el.style.top = '0px'
    el.style.width = `${width}px`
    el.style.height = `${height}px`
    el.style.transform = `translate(${x}px, ${y}px)`
    el.style.zIndex = String(win.zIndex)
    el.style.cursor = win.maximized ? 'default' : 'grab'
    el.style.overflow = 'hidden'
    posRef.current = { x, y }
  }, [layout, getState, id])

  const startResize = (e: ReactMouseEvent<HTMLDivElement>, mode: ResizeMode) => {
    e.preventDefault()
    e.stopPropagation()
    const el = elRef.current
    if (!el) return
    const s = getState()
    const win = s.windowLayout[id]
    if (!win || win.maximized) return

    const startX = e.clientX
    const startY = e.clientY
    const startW = win.width
    const startH = win.height
    const startPos = posRef.current || { x: win.x, y: win.y }
    const startLeft = startPos.x
    const startTop = startPos.y
    const fromLeft = mode === 'left' || mode.endsWith('-left')
    const fromRight = mode === 'right' || mode.endsWith('-right')
    const fromTop = mode === 'top' || mode.startsWith('top-')
    const fromBottom = mode === 'bottom' || mode.startsWith('bottom-')
    const previousCursor = document.body.style.cursor
    const previousUserSelect = document.body.style.userSelect
    document.body.style.cursor = resizeHandles.find((handle) => handle.mode === mode)?.style.cursor || 'default'
    document.body.style.userSelect = 'none'

    const onMove = (me: MouseEvent) => {
      const minimumLeft = id === 'pianoRoll' ? -(el.parentElement?.getBoundingClientRect().left ?? 0) : 0
      const minimumTop = id === 'pianoRoll' ? -(el.parentElement?.getBoundingClientRect().top ?? 0) : 0
      const left = fromLeft ? Math.max(minimumLeft, Math.min(startLeft + startW - 120, startLeft + me.clientX - startX)) : startLeft
      const top = fromTop ? Math.max(minimumTop, Math.min(startTop + startH - 80, startTop + me.clientY - startY)) : startTop
      const width = fromLeft ? startLeft + startW - left : fromRight ? Math.max(120, startW + me.clientX - startX) : startW
      const height = fromTop ? startTop + startH - top : fromBottom ? Math.max(80, startH + me.clientY - startY) : startH
      el.style.width = `${width}px`
      el.style.height = `${height}px`
      el.style.transform = `translate(${left}px, ${top}px)`
      posRef.current = { x: left, y: top }
    }

    const onUp = () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
      document.body.style.cursor = previousCursor
      document.body.style.userSelect = previousUserSelect
      const s2 = getState()
      const w2 = s2.windowLayout[id]
      if (!w2) return
      const p2 = posRef.current || { x: w2.x, y: w2.y }
      const layouts2 = { ...s2.windowLayout }
      layouts2[id] = {
        ...w2,
        width: parseFloat(el.style.width),
        height: parseFloat(el.style.height),
        x: p2.x,
        y: p2.y,
      }
      setState({ windowLayout: layouts2 })
    }

    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }

  const closeWindow = () => {
    const s = getState()
    setState({ windowVisibility: { ...s.windowVisibility, [id]: false } })
  }

  const toggleMaximize = () => {
    const el = elRef.current
    if (!el) return
    const s = getState()
    const win = s.windowLayout[id]
    if (!win) return
    const parent = el.parentElement
    const pw = parent?.clientWidth ?? win.width
    const ph = parent?.clientHeight ?? win.height
    const z = (s.maxZIndex || 10) + 1
    const layouts = { ...s.windowLayout }

    if (!win.maximized) {
      const restoreRect = { x: win.x, y: win.y, width: win.width, height: win.height }
      layouts[id] = { ...win, x: 0, y: 0, width: pw, height: ph, zIndex: z, maximized: true, restoreRect }
      posRef.current = { x: 0, y: 0 }
      el.style.width = `${pw}px`
      el.style.height = `${ph}px`
      el.style.transform = 'translate(0px, 0px)'
    } else {
      const rect = win.restoreRect ?? { x: 6, y: 6, width: Math.min(986, pw), height: Math.min(540, ph) }
      layouts[id] = { ...win, ...rect, zIndex: z, maximized: false, restoreRect: undefined }
      posRef.current = { x: rect.x, y: rect.y }
      el.style.width = `${rect.width}px`
      el.style.height = `${rect.height}px`
      el.style.transform = `translate(${rect.x}px, ${rect.y}px)`
    }
    setState({ windowLayout: layouts, maxZIndex: z })
  }

  if (!layout) return <div ref={elRef}>{children}</div>

  return (
    <div
      ref={elRef}
      data-window-id={id}
      data-maximized={maximized}
      style={{
        border: `2px solid ${theme.panelBorder}`,
        background: theme.panelBg,
        display: 'flex',
        flexDirection: 'column',
      }}
      onPointerDownCapture={() => {
        onActivate?.()
        const s = getState()
        const win = s.windowLayout[id]
        if (!win) return
        const newZ = (s.maxZIndex || 10) + 1
        if (elRef.current) elRef.current.style.zIndex = String(newZ)
        const layouts = { ...s.windowLayout }
        layouts[id] = { ...win, zIndex: newZ }
        setState({ windowLayout: layouts, maxZIndex: newZ })
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 8px',
          background: theme.surface,
          borderBottom: '1px solid ' + theme.panelBorder,
          flexShrink: 0,
          userSelect: 'none',
        }}
        onMouseDown={(e: ReactMouseEvent<HTMLDivElement>) => {
          e.preventDefault()
          const el = elRef.current
          if (!el) return

          const s = getState()
          const win = s.windowLayout[id]
          if (!win || win.maximized) return

          const parent = el.parentElement
          const pw = parent?.clientWidth ?? 1200
          const ph = parent?.clientHeight ?? 800
          const startX = e.clientX
          const startY = e.clientY
          const p = posRef.current
          const startL = p ? p.x : win.x
          const startT = p ? p.y : win.y
          const cw = win.width
          const ch = win.height

          document.body.style.cursor = 'grabbing'
          el.style.cursor = 'grabbing'

          const onMove = (me: MouseEvent) => {
            const dx = me.clientX - startX
            const dy = me.clientY - startY
            const freePianoRoll = id === 'pianoRoll'
            const minimumX = freePianoRoll ? -(parent?.getBoundingClientRect().left ?? 0) : 0
            const minimumY = freePianoRoll ? -(parent?.getBoundingClientRect().top ?? 0) : 0
            const maximumX = freePianoRoll ? pw - Math.min(180, cw / 2) : Math.max(0, pw - cw)
            const maximumY = freePianoRoll ? ph - 28 : Math.max(0, ph - ch)
            const nx = Math.max(minimumX, Math.min(maximumX, startL + dx))
            const ny = Math.max(minimumY, Math.min(maximumY, startT + dy))
            posRef.current = { x: nx, y: ny }
            el.style.transform = `translate(${nx}px, ${ny}px)`
          }

          const onUp = () => {
            document.removeEventListener('mousemove', onMove)
            document.removeEventListener('mouseup', onUp)
            document.body.style.cursor = ''
            el.style.cursor = 'grab'
            const p2 = posRef.current
            if (!p2) return
            const s2 = getState()
            const w2 = s2.windowLayout[id]
            if (!w2) return
            const layouts2 = { ...s2.windowLayout }
            layouts2[id] = { ...w2, x: p2.x, y: p2.y }
            setState({ windowLayout: layouts2 })
          }

          document.addEventListener('mousemove', onMove)
          document.addEventListener('mouseup', onUp)
        }}
      >
        <span style={{ color: theme.text, fontSize: fontSize.sm, fontWeight: 600 }}>
          {title}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {actions && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {actions}
            </div>
          )}
          <WinBtn
            title="Свернуть"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              closeWindow()
            }}
          >
            –
          </WinBtn>
          <WinBtn
            title={maximized ? 'Восстановить' : 'Развернуть'}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              toggleMaximize()
            }}
          >
            {maximized ? '▣' : '□'}
          </WinBtn>
          <WinBtn
            title="Закрыть"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              closeWindow()
            }}
          >
            ×
          </WinBtn>
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {children}
      </div>

      {!maximized && resizeHandles.map(({ mode, style }) => (
        <div key={mode} data-resize-handle={mode}
          style={{ position: 'absolute', zIndex: 10, ...style }}
          onMouseDown={(event) => startResize(event, mode)}>
          {mode === 'bottom-right' && <div style={{
            position: 'absolute', right: 3, bottom: 3, width: 6, height: 6,
            borderRight: `2px solid ${theme.textDim}`, borderBottom: `2px solid ${theme.textDim}`,
          }} />}
        </div>
      ))}
    </div>
  )
}
