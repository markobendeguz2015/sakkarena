let context
export function unlock() {
  if (!window.AudioContext) return
  context ??= new AudioContext()
  if (context.state === 'suspended') context.resume()
}

export function playSound(move) {
  if (!context) return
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
    const sound = context.createOscillator(),
      gain = context.createGain()
    sound.type = 'triangle'
    sound.frequency.setValueAtTime(freq * 1.14, start)
    sound.frequency.exponentialRampToValueAtTime(freq, start + 0.014)
    gain.gain.setValueAtTime(0.001, start)
    gain.gain.linearRampToValueAtTime(0.2, start + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
    sound.connect(gain).connect(context.destination)
    sound.start(start)
    sound.stop(start + 0.2)
  })
}
