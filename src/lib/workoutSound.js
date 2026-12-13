// Timer sounds for rest and interval timers.
//
// Browsers (iOS Safari above all) only let a page make sound from an AudioContext
// that was created or resumed during a user gesture. The old beeps created a new
// context when the timer ran out, with no tap involved, so iPhones stayed silent.
// One shared context is now unlocked on the tap that starts the timer, and later
// beeps reuse it. iOS also ignores navigator.vibrate, so the sound is the only cue.

let ctx = null;

function context() {
  if (typeof window === 'undefined') return null;
  if (ctx && ctx.state !== 'closed') return ctx;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  try {
    ctx = new AudioContextClass();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Call from a click/tap handler that starts a timer. Safe to call often. */
export function unlockTimerSound() {
  const audio = context();
  if (!audio) return;
  try {
    // Play through the iPhone silent switch for these short cues (Safari 16.4+).
    if (navigator.audioSession) navigator.audioSession.type = 'transient';
  } catch { /* optional API */ }
  try {
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    // A silent one-sample buffer finishes the unlock on older iOS versions.
    const buffer = audio.createBuffer(1, 1, 22050);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.start(0);
  } catch { /* audio blocked */ }
}

function tone(audio, frequency, startAt, duration, volume) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'square';
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

/** 'tick' = short cue for the last seconds, 'end' = the timer is over. */
export function playTimerSound(kind = 'end') {
  const audio = context();
  if (!audio) return;
  try {
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const now = audio.currentTime + 0.02;
    if (kind === 'tick') {
      tone(audio, 660, now, 0.09, 0.18);
    } else {
      tone(audio, 880, now, 0.18, 0.3);
      tone(audio, 880, now + 0.25, 0.18, 0.3);
      tone(audio, 1175, now + 0.5, 0.35, 0.32);
    }
  } catch { /* audio blocked */ }
  try {
    if (kind === 'end' && navigator.vibrate) navigator.vibrate([180, 80, 180]);
  } catch { /* vibration unsupported */ }
}
