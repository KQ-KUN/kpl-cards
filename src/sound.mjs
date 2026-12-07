let context;
const cues = {
  tear: [[175,.02,.12,'triangle'],[317,.045,.10,'square'],[478,.08,.12,'triangle']],
  flip: [[380,0,.06,'triangle'],[570,.03,.10,'sine']],
  next: [[290,0,.08,'triangle']],
  rare: [[392,0,.16,'triangle'],[587,.07,.18,'sine'],[784,.13,.3,'sine'],[988,.19,.28,'sine']]
};

export function playCue(name, enabled) {
  if (!enabled || !globalThis.AudioContext) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    for (const [pitch, delay, time, type] of cues[name]) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const onset = context.currentTime + delay;
      oscillator.type = type;
      oscillator.frequency.value = pitch;
      envelope.gain.setValueAtTime(.001, onset);
      envelope.gain.exponentialRampToValueAtTime(type === 'square' ? .018 : .10, onset + .012);
      envelope.gain.exponentialRampToValueAtTime(.001, onset + time);
      oscillator.connect(envelope).connect(context.destination);
      oscillator.start(onset);
      oscillator.stop(onset + time);
    }
  } catch {
    // Browser audio is optional and never delays the draw.
  }
}
