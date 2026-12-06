let audio: AudioContext | null = null;

/** A short sound and vibration when something goes well or wrong. The screen must make sense without them. */
export function feedback(kind: 'ok' | 'error') {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      audio = audio || new AC();
      if (audio.state === 'suspended') void audio.resume();
      const seq = kind === 'ok' ? [[660, 0, 0.12], [880, 0.14, 0.22]] : [[220, 0, 0.3]];
      seq.forEach(([freq, start, dur]) => {
        const o = audio!.createOscillator();
        const g = audio!.createGain();
        o.type = kind === 'ok' ? 'sine' : 'square';
        o.frequency.value = freq;
        g.gain.value = 0.12;
        o.connect(g);
        g.connect(audio!.destination);
        o.start(audio!.currentTime + start);
        o.stop(audio!.currentTime + start + dur);
      });
    }
  } catch { /* optional */ }
  try {
    navigator.vibrate?.(kind === 'ok' ? [80, 50, 80] : [250]);
  } catch { /* Safari on iPhone has no vibrate */ }
}
