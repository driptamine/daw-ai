import { styled } from '@linaria/react'
import { useEffect, useRef, useState } from 'react'
import { PRESET_GROUPS } from '../../audio/presets'
import { MOBILE_QUERY } from '../../styles/mobile'
import { theme } from '../../styles/theme'

const Dialog = styled.dialog`
  width: min(1200px, calc(100vw - 32px));
  height: min(760px, calc(100dvh - 32px));
  max-width: none;
  max-height: none;
  margin: auto;
  color: ${theme.text};
  background: ${theme.panelBg};
  border: 1px solid ${theme.panelBorder};
  border-radius: 6px;
  overflow: hidden;

  &[open] { display: flex; flex-direction: column; }
  &::backdrop { background: #0009; }
  header { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; }
  h2 { font-size: 16px; color: ${theme.textBright}; }
  h3 { font-size: 12px; color: ${theme.textBright}; margin-bottom: 8px; }
  input, button {
    color: inherit;
    background: ${theme.surface};
    border: 1px solid ${theme.panelBorder};
    border-radius: 4px;
    padding: 8px 10px;
    font: inherit;
  }
  input { margin: 0 12px 8px; }
  button { cursor: pointer; }
  button:hover, button:focus-visible { border-color: ${theme.accentBright}; background: ${theme.surfaceRaised}; }

  @media ${MOBILE_QUERY} {
    width: calc(100vw - 16px);
    height: calc(100dvh - 16px);
    input { font-size: 16px; }
    button { min-height: 44px; }
  }
`

const Instruments = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 12px 12px;
  section { padding: 12px 0; }
  section + section { border-top: 1px solid ${theme.panelBorder}; }
  ul {
    list-style: none;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 140px), 1fr));
    gap: 6px;
  }
  button { display: block; text-align: left; width: 100%; height: 100%; overflow-wrap: anywhere; }
  button[aria-pressed='true'] { border-color: ${theme.green}; color: ${theme.textBright}; }

  @media ${MOBILE_QUERY} {
    ul { grid-template-columns: repeat(auto-fill, minmax(min(100%, 125px), 1fr)); }
  }
`

export default function AddInstrumentDialog({ onSelect, onClose, title = 'Add instrument', selectedId }: {
  onSelect: (instrument: { id: string; label: string }) => void
  onClose: () => void
  title?: string
  selectedId?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const groups = PRESET_GROUPS.map((group) => ({
    label: group.label,
    options: group.options.filter((instrument) => `${group.label} ${instrument.label}`.toLowerCase().includes(query)),
  })).filter((group) => group.options.length)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  return (
    <Dialog ref={dialog} aria-label={title} onCancel={(event) => { event.preventDefault(); onClose() }}>
      <header>
        <h2>{title}</h2>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      <input type="search" aria-label="Search instruments" placeholder="Search instruments" value={search}
        onChange={(event) => setSearch(event.target.value)} />
      <Instruments>
        {groups.map((group) => <section key={group.label}>
          <h3>{group.label}</h3>
          <ul>{group.options.map((preset) => <li key={preset.id}>
            <button type="button" aria-pressed={selectedId === preset.id} onClick={() => onSelect(preset)}>{preset.label}</button>
          </li>)}</ul>
        </section>)}
        {!groups.length && <p role="status">No instruments found.</p>}
      </Instruments>
    </Dialog>
  )
}
