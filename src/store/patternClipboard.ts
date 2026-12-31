import type { Channel, NoteEvent, Pattern, StoreState } from './types'
import { getPatternPreset } from './instruments'
import { theme } from '../styles/theme'
import { getNoteEvents } from '../audio/patternNotes'

const STORAGE_KEY = 'beatbang:pattern-clipboard:v1'

interface CopiedPattern {
  kind: 'beatbang-pattern'
  version: 1
  pattern: Omit<Pattern, 'id' | 'channelId'>
  channel?: Pick<Channel, 'name' | 'preset' | 'vol' | 'pan' | 'sendA' | 'sendB'>
}

function validNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function validEvent(value: unknown): value is NoteEvent {
  if (!value || typeof value !== 'object') return false
  const event = value as Partial<NoteEvent>
  return validNumber(event.offsetSteps, 0, 1) && validNumber(event.durationSteps, 0.001, 4096)
    && validNumber(event.velocity, 0, 1)
}

function parseCopy(text: string): CopiedPattern | null {
  if (text.length > 2_000_000) return null
  try {
    const data = JSON.parse(text) as Partial<CopiedPattern>
    if (data.kind !== 'beatbang-pattern' || data.version !== 1 || !data.pattern) return null
    const pattern = data.pattern
    if ('id' in pattern || 'channelId' in pattern) return null
    if (typeof pattern.name !== 'string' || pattern.name.length > 200 || !Array.isArray(pattern.notes) || pattern.notes.length > 4096) return null
    if (!pattern.notes.every((note) => {
      if (typeof note !== 'string') return false
      const match = /^(-?\d+)-(\d+)$/.exec(note)
      return !!match && Number(match[1]) >= -36 && Number(match[1]) <= 91 && Number(match[2]) <= 4096
    })) return null
    if (pattern.soundPreset !== undefined && (typeof pattern.soundPreset !== 'string' || pattern.soundPreset.length > 256)) return null
    if (pattern.lengthSteps !== undefined && !validNumber(pattern.lengthSteps, 1, 4096)) return null
    if (pattern.midiChannel !== undefined && !validNumber(pattern.midiChannel, 0, 15)) return null
    if (pattern.midiProgram !== undefined && !validNumber(pattern.midiProgram, 0, 127)) return null
    if (pattern.noteEvents !== undefined) {
      if (!pattern.noteEvents || typeof pattern.noteEvents !== 'object' || Array.isArray(pattern.noteEvents)) return null
      const notes = new Set(pattern.notes)
      for (const [key, events] of Object.entries(pattern.noteEvents)) {
        if (!notes.has(key) || !Array.isArray(events) || events.length > 256 || !events.every(validEvent)) return null
      }
    }
    if (data.channel !== undefined) {
      const channel = data.channel
      if (!channel || typeof channel.name !== 'string' || channel.name.length > 200 || typeof channel.preset !== 'string' || channel.preset.length > 256
        || !validNumber(channel.vol, 0, 100) || !validNumber(channel.pan, 0, 128)
        || !validNumber(channel.sendA, 0, 100) || !validNumber(channel.sendB, 0, 100)) return null
    }
    return data as CopiedPattern
  } catch {
    return null
  }
}

export async function copyCurrentPattern(state: StoreState): Promise<string> {
  const source = state.patterns.find((pattern) => pattern.id === state.currentPattern)
  if (!source) throw new Error('Select a pattern first.')
  const { id: _id, channelId, ...pattern } = source
  void _id
  const sourceChannel = state.channels.find((channel) => channel.id === channelId)
  const copy: CopiedPattern = {
    kind: 'beatbang-pattern', version: 1,
    pattern: { ...pattern, soundPreset: getPatternPreset(state, source),
      noteEvents: Object.fromEntries(source.notes.map((key) => [key, getNoteEvents(source, key, state.bpm)])) },
    ...(sourceChannel && { channel: {
      name: sourceChannel.name, preset: sourceChannel.preset, vol: sourceChannel.vol,
      pan: sourceChannel.pan, sendA: sourceChannel.sendA, sendB: sourceChannel.sendB,
    } }),
  }
  const text = JSON.stringify(copy)
  let saved = false
  try { localStorage.setItem(STORAGE_KEY, text); saved = true } catch { /* Clipboard may still work. */ }
  try { await navigator.clipboard.writeText(text); saved = true } catch { /* Same-origin tabs can use local storage. */ }
  if (!saved) throw new Error('Browser clipboard is unavailable.')
  return source.name
}

async function readCopy(): Promise<CopiedPattern> {
  try {
    const copied = parseCopy(await navigator.clipboard.readText())
    if (copied) return copied
  } catch { /* Use the BeatBang copy from this browser. */ }
  try {
    const copied = parseCopy(localStorage.getItem(STORAGE_KEY) ?? '')
    if (copied) return copied
  } catch { /* Storage may be disabled. */ }
  throw new Error('Copy a pattern first, then paste it here.')
}

export async function pasteCopiedPattern(state: StoreState): Promise<Pattern> {
  const copy = await readCopy()
  let channels = state.channels
  let channelId: number | undefined
  if (copy.channel) {
    const matching = channels.find((channel) => channel.name === copy.channel?.name && channel.preset === copy.channel.preset && !channel.mute)
    if (matching) channelId = matching.id
    else {
      channelId = Math.max(0, ...channels.map((channel) => channel.id)) + 1
      channels = [...channels, {
        ...copy.channel, id: channelId, color: theme.stepColors[channels.length % theme.stepColors.length],
        steps: Array<number>(16).fill(0), mute: false, solo: false,
      }]
    }
  }
  const id = Math.max(0, ...state.patterns.map((pattern) => pattern.id)) + 1
  const baseName = copy.pattern.name.trim() || `Pattern ${id}`
  let name = baseName
  for (let number = 2; state.patterns.some((pattern) => pattern.name.toLowerCase() === name.toLowerCase()); number += 1) {
    name = `${baseName} ${number}`
  }
  const pattern: Pattern = { ...copy.pattern, id, name, ...(channelId !== undefined ? { channelId } : {}) }
  state.setState({ channels, patterns: [...state.patterns, pattern], currentPattern: id, selectedChannelId: channelId })
  return pattern
}
