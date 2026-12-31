import { styled } from '@linaria/react'
import { useEffect, useRef, useState } from 'react'
import { PRESET_GROUPS } from '../../audio/presets'
import { MOBILE_QUERY } from '../../styles/mobile'
import { theme } from '../../styles/theme'

const Dialog = styled.dialog`
  width: min(420px, calc(100vw - 24px));
  max-height: min(560px, calc(100dvh - 24px));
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
  h3 { font-size: 11px; color: ${theme.text}; padding: 10px 0 4px; }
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
    input { font-size: 16px; }
    button { min-height: 44px; }
  }
`

const Instruments = styled.div`
  min-height: 0;
  overflow-y: auto;
  padding: 0 12px 12px;
  ul { list-style: none; display: grid; gap: 3px; }
  button { display: block; text-align: left; width: 100%; }
`

export default function AddInstrumentDialog({ onAdd, onClose }: {
  onAdd: (instrument: { id: string; label: string }) => void
  onClose: () => void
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
    <Dialog ref={dialog} aria-labelledby="add-instrument-title" onCancel={(event) => { event.preventDefault(); onClose() }}>
      <header>
        <h2 id="add-instrument-title">Add instrument</h2>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      <input type="search" aria-label="Search instruments" placeholder="Search instruments" value={search}
        onChange={(event) => setSearch(event.target.value)} />
      <Instruments>
        {groups.map((group) => <section key={group.label}>
          <h3>{group.label}</h3>
          <ul>{group.options.map((preset) => <li key={preset.id}>
            <button type="button" onClick={() => onAdd(preset)}>{preset.label}</button>
          </li>)}</ul>
        </section>)}
        {!groups.length && <p role="status">No instruments found.</p>}
      </Instruments>
    </Dialog>
  )
}
