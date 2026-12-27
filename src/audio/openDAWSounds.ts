export const OPENDAW_PRESETS = {
  odVaporLead: { label: 'Vaporisateur · Lead', sample: 'vaporLead', previewMidi: 60 },
  odVaporPad: { label: 'Vaporisateur · Pad', sample: 'vaporPad', previewMidi: 60 },
  odNeon: { label: 'Neon', sample: 'neon', previewMidi: 60 },
  odTubular: { label: 'Tubular', sample: 'tubular', previewMidi: 60 },
} as const

export type OpenDAWPresetId = keyof typeof OPENDAW_PRESETS

export function isOpenDAWPreset(id: string): id is OpenDAWPresetId {
  return Object.prototype.hasOwnProperty.call(OPENDAW_PRESETS, id)
}
