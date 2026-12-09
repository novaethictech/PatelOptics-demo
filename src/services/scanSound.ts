let context: AudioContext | undefined;
/** Called from the scan form's user gesture; audio failure must never block billing. */
export async function playScanBeep(enabled = true) {
  if (!enabled) return false;
  try {
    context ||= new AudioContext();
    if (context.state === 'closed') context = new AudioContext();
    if (context.state === 'suspended') await context.resume();
    if (context.state !== 'running') return false;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(1046, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(.09, start + .008);
    gain.gain.linearRampToValueAtTime(0, start + .09);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(start); oscillator.stop(start + .1);
    return true;
  } catch { return false; }
}
