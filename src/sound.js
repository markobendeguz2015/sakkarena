let context
const clips = {}
function clip(name) {
  if (!clips[name]) {
    const audio = new Audio(new URL('../assets/' + name + '.wav?v=5', import.meta.url).href)
    audio.preload = 'auto'
    clips[name] = audio
  }
  return clips[name]
}
if (typeof Audio !== 'undefined') clip('move')

export function stopSounds() {
  for (const audio of Object.values(clips)) audio.pause()
}

export function unlock() {
  try {
    const AudioEngine = window.AudioContext || window.webkitAudioContext
    if (!AudioEngine) return
    if (!context || context.state === 'closed') context = new AudioEngine()
    if (context.state !== 'running') context.resume().catch(() => {})
  } catch {
    context = null
  }
}

export const voices = {
  classic: 'Klasszikus',
  wood: 'Halk fakoppanás',
  crystal: 'Kristály',
  synth: 'Elektronikus',
}

// Each partial has its own pitch, amplitude and decay. Short, inharmonic
// resonances give wood a knock, while the crystal overtones ring out.
const partials = {
  classic: [['triangle', 1, 0.2, 0.18]],
  crystal: [
    ['sine', 2, 0.16, 0.48],
    ['sine', 4.01, 0.07, 0.29],
    ['sine', 5.55, 0.04, 0.22],
  ],
  synth: [
    ['triangle', 0.7, 0.17, 0.22],
    ['sine', 1.4, 0.15, 0.16],
  ],
}
// A brief contact transient followed by the resonances of the board and base.
function knock(start, pitch, volume) {
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil(rate * 0.19), rate)
  const samples = buffer.getChannelData(0)
  const tuning = pitch * (0.97 + Math.random() * 0.06)
  let grain = 0
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    grain += 0.45 * (Math.random() * 2 - 1 - grain)
    const phase = 2 * Math.PI * t * tuning
    const body =
      0.26 * Math.sin(phase * 196) * Math.exp(-21 * t) +
      0.32 * Math.sin(phase * 483) * Math.exp(-32 * t) +
      0.21 * Math.sin(phase * 918) * Math.exp(-60 * t) +
      0.15 * Math.sin(phase * 1840) * Math.exp(-151 * t)
    samples[i] = volume * Math.min(1, t * 2800) * Math.tanh(2.1 * (body + grain * 0.65 * Math.exp(-150 * t)))
  }
  const source = context.createBufferSource()
  source.buffer = buffer
  source.connect(context.destination)
  source.start(context.currentTime + 0.015 + start)
}

// Play a complete, preloaded impact through the browser's media output.
export async function playSound(move, voice = 'wood') {
  if (!context || context.state !== 'running') unlock()
  if (voice === 'wood' || context?.state !== 'running') {
    try {
      const audio = clip(move?.captured ? 'take' : move?.san.startsWith('O-O') ? 'castle' : 'move')
      // Keep the original transient by resampling instead of time-stretching.
      const rate = { p: 1.04, n: 1, b: 1.02, r: 0.96, q: 0.95, k: 0.93 }[move?.piece] || 1
      if ('preservesPitch' in audio) {
        audio.preservesPitch = false
        audio.playbackRate = move ? rate * (0.985 + Math.random() * 0.03) : 1
      }
      audio.currentTime = 0
      await audio.play()
      return true
    } catch (error) {
      if (error.name === 'AbortError') return false
      if (context?.state !== 'running') {
        document.dispatchEvent(new Event('soundblocked'))
        return false
      }
    }
  }
  synthesize(move, voice)
  return true
}

function synthesize(move, voice) {
  if (!Object.hasOwn(voices, voice)) voice = 'classic'
  const now = context.currentTime + 0.015
  if (voice === 'wood') {
    const pitch = { p: 1.13, n: 1.02, b: 1.04, r: 0.94, q: 0.9, k: 0.86 }[move?.piece] || 1
    if (move?.captured) knock(0, 1.06, 0.13)
    knock(move?.captured ? 0.067 : 0, pitch * 0.85, 0.42)
    if (move?.san.startsWith('O-O')) knock(0.135, 0.94, 0.32)
    return
  }
  const tones = move?.san.endsWith('#')
    ? [392, 494, 587, 784]
    : move?.san.endsWith('+')
      ? [360, 540]
      : move?.captured
        ? [196, 147]
        : [282]
  tones.forEach((freq, i) => {
    const start = now + i * 0.09
    for (const [type, multiple, volume, decay] of partials[voice]) {
      const sound = context.createOscillator(),
        gain = context.createGain()
      sound.type = type
      const pitch = freq * multiple
      sound.frequency.setValueAtTime(
        pitch * (voice === 'synth' ? 0.53 : voice === 'crystal' ? 1 : 1.14),
        start,
      )
      sound.frequency.exponentialRampToValueAtTime(pitch, start + (voice === 'synth' ? 0.06 : 0.014))
      gain.gain.setValueAtTime(0.001, start)
      gain.gain.linearRampToValueAtTime(volume, start + 0.004)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + decay)
      sound.connect(gain).connect(context.destination)
      sound.start(start)
      sound.stop(start + decay + 0.02)
    }
  })
}
