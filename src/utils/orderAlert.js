// Prominent alert reserved for order events (new order placed, order assigned to a vendor).
// Other notification sounds keep their existing, quieter tones.
let sharedContext = null

export const playProminentOrderAlert = () => {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return

    sharedContext = sharedContext || new AudioContextClass()
    const audioContext = sharedContext
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {})

    // Compressor keeps the loud square-wave bursts from clipping while still maximizing perceived volume.
    const compressor = audioContext.createDynamicsCompressor()
    const master = audioContext.createGain()
    master.gain.value = 1
    compressor.connect(master)
    master.connect(audioContext.destination)

    const playTone = (frequency, startTime, duration) => {
      const oscillator = audioContext.createOscillator()
      const gain = audioContext.createGain()
      oscillator.type = 'square'
      oscillator.frequency.setValueAtTime(frequency, startTime)
      gain.gain.setValueAtTime(0.0001, startTime)
      gain.gain.exponentialRampToValueAtTime(0.8, startTime + 0.015)
      gain.gain.setValueAtTime(0.8, startTime + duration - 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)
      oscillator.connect(gain)
      gain.connect(compressor)
      oscillator.start(startTime)
      oscillator.stop(startTime + duration + 0.02)
    }

    const start = audioContext.currentTime
    for (let burst = 0; burst < 3; burst += 1) {
      const offset = start + burst * 0.75
      playTone(988, offset, 0.2)
      playTone(1319, offset + 0.22, 0.2)
      playTone(988, offset + 0.44, 0.2)
    }
  } catch {
    // Sound is best-effort because browsers may block autoplay.
  }
}
