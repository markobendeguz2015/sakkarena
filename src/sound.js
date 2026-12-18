let context
export function unlock() {
  if (!window.AudioContext) return
  context ??= new AudioContext()
  if (context.state === 'suspended') context.resume()
}

export const voices = {
  classic: 'Klasszikus',
  wood: 'Fa koppanás',
  crystal: 'Kristály',
  synth: 'Elektronikus',
}

// Each partial has its own pitch, amplitude and decay. Short, inharmonic
// resonances give wood a knock, while the crystal overtones ring out.
const partials = {
  classic: [['triangle', 1, 0.2, 0.18]],
  wood: [
    ['sine', 1.45, 0.32, 0.078],
    ['sine', 2.52, 0.17, 0.047],
    ['triangle', 4.28, 0.085, 0.025],
  ],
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
export function playSound(move, voice = 'classic') {
  if (!context) return
  if (!Object.hasOwn(voices, voice)) voice = 'classic'
  const now = context.currentTime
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
      gain.gain.linearRampToValueAtTime(volume, start + (voice === 'wood' ? 0.001 : 0.004))
      gain.gain.exponentialRampToValueAtTime(0.0001, start + decay)
      sound.connect(gain).connect(context.destination)
      sound.start(start)
      sound.stop(start + decay + 0.02)
    }
  })
}
