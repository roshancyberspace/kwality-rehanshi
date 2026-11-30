// Loud, distinct alert sounds for the vendor and admin panels.
//   booking  -> new booking / booking assigned   (triple "ding-dong-ding" bursts)
//   rejected -> vendor rejected a booking         (falling siren sweeps)
//   vendor   -> new vendor onboarded              (rising fanfare arpeggio)
// Other notification sounds keep their existing, quieter tones.
let sharedContext = null

const getContext = () => {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return null

  sharedContext = sharedContext || new AudioContextClass()
  if (sharedContext.state === 'suspended') sharedContext.resume().catch(() => {})
  return sharedContext
}

// Browsers block audio until the user interacts once; unlock the shared context on the first gesture.
if (typeof window !== 'undefined') {
  const unlock = () => {
    try {
      getContext()
    } catch {
      // ignore
    }
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('keydown', unlock)
  }
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', unlock)
}

const buildOutput = (audioContext) => {
  // Compressor keeps the loud bursts from clipping while still maximizing perceived volume.
  const compressor = audioContext.createDynamicsCompressor()
  const master = audioContext.createGain()
  master.gain.value = 1
  compressor.connect(master)
  master.connect(audioContext.destination)
  return compressor
}

const playTone = (audioContext, output, { frequency, endFrequency, start, duration, type = 'square', volume = 0.8 }) => {
  const oscillator = audioContext.createOscillator()
  const gain = audioContext.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, start)
  if (endFrequency) oscillator.frequency.linearRampToValueAtTime(endFrequency, start + duration)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015)
  gain.gain.setValueAtTime(volume, start + Math.max(0.02, duration - 0.03))
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  oscillator.connect(gain)
  gain.connect(output)
  oscillator.start(start)
  oscillator.stop(start + duration + 0.02)
}

const playPattern = (pattern) => {
  try {
    const audioContext = getContext()
    if (!audioContext) return
    const output = buildOutput(audioContext)
    const start = audioContext.currentTime
    pattern(audioContext, output, start)
  } catch {
    // Sound is best-effort because browsers may block autoplay.
  }
}

// Fallback when the audio file can't play: three bursts of high-low-high beeps.
const playBookingBeeps = () => playPattern((ctx, out, start) => {
  for (let burst = 0; burst < 3; burst += 1) {
    const offset = start + burst * 0.75
    playTone(ctx, out, { frequency: 988, start: offset, duration: 0.2 })
    playTone(ctx, out, { frequency: 1319, start: offset + 0.22, duration: 0.2 })
    playTone(ctx, out, { frequency: 988, start: offset + 0.44, duration: 0.2 })
  }
})

// Custom recording played when a booking is received (public/sounds/booking-alert.mp3).
const BOOKING_ALERT_SRC = `${import.meta.env.BASE_URL || '/'}sounds/booking-alert.mp3`
let bookingAudio = null

// New booking: play the recorded alert; restart it if a new booking arrives while it is playing.
export const playProminentOrderAlert = () => {
  try {
    if (typeof Audio === 'undefined') {
      playBookingBeeps()
      return
    }
    bookingAudio = bookingAudio || new Audio(BOOKING_ALERT_SRC)
    bookingAudio.volume = 1
    bookingAudio.currentTime = 0
    const playing = bookingAudio.play()
    if (playing?.catch) playing.catch(() => playBookingBeeps())
  } catch {
    playBookingBeeps()
  }
}

// Vendor rejected booking: urgent falling siren, repeated four times.
export const playBookingRejectedAlert = () => playPattern((ctx, out, start) => {
  for (let sweep = 0; sweep < 4; sweep += 1) {
    const offset = start + sweep * 0.6
    playTone(ctx, out, { frequency: 1400, endFrequency: 450, start: offset, duration: 0.55, type: 'sawtooth', volume: 0.7 })
  }
})

// New vendor onboarded: bright rising C-E-G-C fanfare played twice.
export const playNewVendorAlert = () => playPattern((ctx, out, start) => {
  const notes = [523, 659, 784, 1047]
  for (let round = 0; round < 2; round += 1) {
    notes.forEach((frequency, index) => {
      playTone(ctx, out, {
        frequency,
        start: start + round * 1.2 + index * 0.16,
        duration: index === notes.length - 1 ? 0.5 : 0.18,
        type: 'triangle',
        volume: 0.9,
      })
    })
  }
})
