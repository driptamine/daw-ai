import { styled } from '@linaria/react'
import { theme, fontSize } from '../../styles/theme'
import { useStore } from '../../store/useStore'
import { playChannel } from '../../audio/engine'
import SoundSelect from '../SoundSelect/SoundSelect'
import { useEffect, useState, useCallback, useRef } from 'react'
import { MOBILE_QUERY } from '../../styles/mobile'
import { addChannel, bindSelectedChannel } from '../../store/instruments'
import AddInstrumentDialog from './AddInstrumentDialog'

const Container = styled.div`
  background: ${theme.panelBg};
  display: flex;
  flex-direction: column;
  flex: 1;
  overflow: hidden;

  @media ${MOBILE_QUERY} {
    overflow: auto;
  }
`

const StepNumbers = styled.div`
  display: flex;
  gap: 1px;
  padding: 4px 8px;
  background: ${theme.surface};
  border-bottom: 1px solid ${theme.panelBorder};
  padding-left: 48px;
  @media ${MOBILE_QUERY} { width: max-content; position: sticky; top: 0; z-index: 2; padding-left: 52px; }
`

const StepNum = styled.div<{ $beat: boolean; $current: boolean }>`
  width: 24px;
  text-align: center;
  font-size: ${fontSize.xs};
  color: ${theme.textDim};
  font-weight: ${({ $beat }) => ($beat ? 700 : 400)};
  color: ${({ $beat }) => ($beat ? theme.text : theme.textDim)};
  background: ${({ $current }) => ($current ? theme.accentDim : 'transparent')};
  border-radius: 2px;
`

const ScrollArea = styled.div`
  overflow-y: auto;
  overflow-x: hidden;
  flex: 1;
  @media ${MOBILE_QUERY} { flex: none; width: max-content; overflow: visible; }
`

const Row = styled.div<{ $even: boolean }>`
  display: flex;
  align-items: center;
  height: 32px;
  border-bottom: 1px solid ${theme.panelBorder};
  background: ${({ $even }) => ($even ? theme.panelBg : theme.surface)};
  position: relative;
  @media ${MOBILE_QUERY} { height: 44px; }

  &:hover {
    background: #252525;
  }
`

const ChannelName = styled.button<{ $selected: boolean }>`
  width: 48px;
  min-height: 26px;
  padding: 0 3px;
  display: flex;
  align-items: center;
  gap: 3px;
  border: 0;
  background: transparent;
  font-size: ${fontSize.xs};
  color: ${theme.text};
  flex-shrink: 0;
  cursor: pointer;
  touch-action: manipulation;

  &::before {
    content: '';
    width: 7px;
    height: 7px;
    flex-shrink: 0;
    border-radius: 50%;
    background: ${({ $selected }) => $selected ? theme.green : theme.textDim};
  }
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  &:hover {
    color: ${theme.accent};
  }
  @media ${MOBILE_QUERY} { min-height: 44px; }
`

const MuteButton = styled.button`
  color: ${theme.text};
  background: ${theme.panelBg};
  border: 1px solid ${theme.panelBorder};
  border-radius: 3px;
  padding: 2px 4px;
  font-size: ${fontSize.xs};
  cursor: pointer;
  &[aria-pressed='true'] { color: ${theme.red}; }
  @media ${MOBILE_QUERY} { min-height: 36px; }
`

const Steps = styled.div`
  display: flex;
  gap: 1px;
  flex: 1;
  padding: 2px 4px;
`

const Step = styled.div<{ $active: boolean; $color: string; $muted: boolean }>`
  width: 24px;
  height: 24px;
  @media ${MOBILE_QUERY} { height: 36px; touch-action: manipulation; }
  border-radius: 3px;
  background: ${({ $active, $color }) => ($active ? $color : '#2a2a2a')};
  cursor: pointer;
  border: 1px solid ${({ $active, $color }) => ($active ? $color : '#333')};
  transition: all 0.05s;
  opacity: ${({ $muted }) => ($muted ? 0.3 : 1)};

  &:hover {
    border-color: ${theme.textDim};
    opacity: 0.9;
  }

  &:active {
    transform: scale(0.9);
  }
`

const Controls = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 6px;
  flex-shrink: 0;
`

const Level = styled.div`
  width: 32px;
  height: 4px;
  background: #2a2a2a;
  border-radius: 2px;
  position: relative;
  overflow: hidden;
  cursor: pointer;
`

const LevelFill = styled.div<{ $val: number }>`
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  width: ${({ $val }) => $val}%;
  background: ${theme.accent};
  border-radius: 2px;
`

const ChanLabel = styled.span`
  font-size: ${fontSize.xs};
  color: ${theme.textDim};
  width: 20px;
  text-align: right;
`

const Footer = styled.footer`
  flex-shrink: 0;
  padding: 4px 8px;
  background: ${theme.surface};
  border-top: 1px solid ${theme.panelBorder};

  @media ${MOBILE_QUERY} { position: sticky; left: 0; bottom: 0; z-index: 3; }
`

const AddButton = styled.button`
  min-width: 36px;
  min-height: 26px;
  font-size: 18px;
  color: ${theme.textBright};
  background: ${theme.panelBg};
  border: 1px solid ${theme.accent};
  border-radius: 4px;
  cursor: pointer;

  &:hover, &:focus-visible { background: ${theme.accentDim}; }
  @media ${MOBILE_QUERY} { min-height: 44px; min-width: 44px; }
`

export default function ChannelRack({ onOpenPianoRoll }: { onOpenPianoRoll?: (channelId: number) => void }) {
  const { getState, subscribe } = useStore()
  const [, forceUpdate] = useState(0)
  const [addingInstrument, setAddingInstrument] = useState(false)
  const [newChannelId, setNewChannelId] = useState<number | null>(null)
  const newRow = useRef<HTMLDivElement>(null)

  useEffect(() => {
    return subscribe(() => forceUpdate((n) => n + 1))
  }, [subscribe])

  useEffect(() => {
    if (newChannelId !== null) newRow.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [newChannelId])

  const state = getState()
  const { channels, currentStep } = state
  const selectedChannelId = state.selectedChannelId ?? state.patterns.find(({ id }) => id === state.currentPattern)?.channelId

  const handleToggleStep = useCallback((chIdx: number, stepIdx: number) => {
    const ch = channels[chIdx]
    const newSteps = [...ch.steps]
    const turningOn = !newSteps[stepIdx]
    newSteps[stepIdx] = turningOn ? 1 : 0
    const newChannels = channels.map((c, i) =>
      i === chIdx ? { ...c, steps: newSteps } : c,
    )
    const s = getState()
    s.setState({ channels: newChannels })
    if (turningOn) playChannel(ch.preset || 'synth', ((ch.vol ?? 100) / 100) * 0.9, undefined, ch.id)
  }, [channels, getState])

  const handlePresetChange = useCallback((chIdx: number, presetId: string) => {
    const newChannels = channels.map((c, i) =>
      i === chIdx ? { ...c, preset: presetId } : c,
    )
    getState().setState({ channels: newChannels })
    playChannel(presetId, 0.9, undefined, channels[chIdx]?.id)
  }, [channels, getState])

  const handleMuteToggle = useCallback((chIdx: number) => {
    const newChannels = channels.map((c, i) =>
      i === chIdx ? { ...c, mute: !c.mute } : c,
    )
    getState().setState({ channels: newChannels })
  }, [channels, getState])

  return (
    <Container>
      <StepNumbers>
        {Array.from({ length: 16 }, (_, i) => (
          <StepNum key={i} $beat={(i + 1) % 4 === 0} $current={i === currentStep % 16}>
            {i + 1}
          </StepNum>
        ))}
      </StepNumbers>

      <ScrollArea>
        {channels.map((ch, chIdx) => (
          <Row key={ch.id} ref={ch.id === newChannelId ? newRow : undefined} $even={chIdx % 2 === 0}>
            <ChannelName type="button" title={ch.name} $selected={ch.id === selectedChannelId}
              aria-label={`Select ${ch.name}`} aria-pressed={ch.id === selectedChannelId}
              onKeyDown={(event) => { if (event.code === 'Space') event.stopPropagation() }}
              onClick={() => {
                const current = getState()
                current.setState({ selectedChannelId: ch.id })
                bindSelectedChannel(getState())
              }}
              onDoubleClick={() => onOpenPianoRoll?.(ch.id)}>
              <span>{ch.name}</span>
            </ChannelName>
            <Steps>
              {ch.steps.map((active, stepIdx) => (
                <Step
                  key={stepIdx}
                  $active={active !== 0}
                  $color={ch.color}
                  $muted={ch.mute}
                  onClick={() => handleToggleStep(chIdx, stepIdx)}
                />
              ))}
            </Steps>
            <Controls>
              <MuteButton type="button" title={`Mute ${ch.name}`} aria-label={`Mute ${ch.name}`} aria-pressed={ch.mute}
                onClick={() => handleMuteToggle(chIdx)}>M</MuteButton>
              <SoundSelect compact channelId={ch.id} value={ch.preset || 'synth'} onChange={(preset) => handlePresetChange(chIdx, preset)} />
              <ChanLabel>{ch.vol}</ChanLabel>
              <Level onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect()
                const pct = ((e.clientX - rect.left) / rect.width) * 100
                const newVol = Math.max(0, Math.min(100, Math.round(pct)))
                const newChannels = channels.map((c, i) =>
                  i === chIdx ? { ...c, vol: newVol } : c,
                )
                getState().setState({ channels: newChannels })
              }}>
                <LevelFill $val={ch.vol} />
              </Level>
            </Controls>
          </Row>
        ))}
      </ScrollArea>
      <Footer>
        <AddButton type="button" title="Add instrument" aria-label="Add instrument" aria-haspopup="dialog"
          onClick={() => setAddingInstrument(true)}>+</AddButton>
      </Footer>
      {addingInstrument && <AddInstrumentDialog onClose={() => setAddingInstrument(false)}
        onSelect={({ id, label }) => {
          setNewChannelId(addChannel(getState(), label, id))
          setAddingInstrument(false)
        }} />}
    </Container>
  )
}
