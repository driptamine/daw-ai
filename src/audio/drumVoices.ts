import type { PresetFn, SoundPreset } from './presets'

export function drumVoices(noiseSource: (ctx: AudioContext, time: number) => AudioBufferSourceNode): Record<string, SoundPreset> {
  const thump = (from: number, to: number, sweep: number, tail: number, level: number, wave: OscillatorType = 'sine'): PresetFn =>
    (ctx, out, t, _freq, _dur, vel) => {
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      oscillator.type = wave
      oscillator.frequency.setValueAtTime(from, t)
      oscillator.frequency.exponentialRampToValueAtTime(to, t + sweep)
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(vel * level, t + 0.002)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + tail)
      oscillator.connect(gain).connect(out)
      oscillator.start(t)
      oscillator.stop(t + tail)
    }

  const noise = (cutoff: number, tail: number, level: number, filter: BiquadFilterType = 'highpass'): PresetFn =>
    (ctx, out, t, _freq, _dur, vel) => {
      const source = noiseSource(ctx, t)
      const tone = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      tone.type = filter
      tone.frequency.value = Math.min(cutoff, ctx.sampleRate * 0.45)
      tone.Q.value = 0.8
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(vel * level, t + 0.001)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + tail)
      source.connect(tone).connect(gain).connect(out)
      source.stop(t + tail)
    }

  const layer = (...voices: PresetFn[]): PresetFn => (...args) => voices.forEach((voice) => voice(...args))
  const hit = (label: string, fn: PresetFn): SoundPreset => ({ label, fn, previewMidi: 36, drum: true })
  const sub808: PresetFn = (ctx, out, t, freq, dur, vel) => {
    const end = t + Math.max(0.06, dur)
    const osc = ctx.createOscillator()
    const overtone = ctx.createOscillator()
    const harmonicGain = ctx.createGain()
    const gain = ctx.createGain()
    osc.frequency.setValueAtTime(freq * 1.8, t)
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.024)
    overtone.frequency.value = freq * 2
    harmonicGain.gain.value = 0.14
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(vel * 0.72, t + 0.005)
    gain.gain.linearRampToValueAtTime(vel * 0.45, end)
    gain.gain.exponentialRampToValueAtTime(0.0001, end + 0.15)
    osc.connect(gain)
    overtone.connect(harmonicGain).connect(gain)
    gain.connect(out)
    for (const voice of [osc, overtone]) {
      voice.start(t)
      voice.stop(end + 0.15)
    }
  }

  return {
    kickPunch: hit('Kick · Punch', layer(thump(210, 52, 0.047, 0.29, 0.82), noise(2200, 0.021, 0.2, 'bandpass'))),
    kick808: hit('Kick · 808', thump(144, 42, 0.083, 0.72, 0.83)),
    snareTight: hit('Snare · Tight', layer(thump(225, 165, 0.037, 0.093, 0.40, 'triangle'), noise(1500, 0.135, 0.56))),
    snareWide: hit('Snare · Long Tail', layer(thump(185, 122, 0.052, 0.16, 0.35, 'triangle'), noise(2850, 0.34, 0.66, 'bandpass'))),
    hatTight: hit('Hi-Hat · Tight Closed', noise(8500, 0.054, 0.57)),
    hatOpenLong: hit('Hi-Hat · Long Open', layer(noise(6300, 0.48, 0.45), noise(3800, 0.20, 0.22, 'bandpass'))),
    bass808: { label: '808 · Tuned Sub Bass', fn: sub808, previewMidi: 33 },
  }
}
