// A lightly swung backing trio. Chord changes travel with the timeline notes.
// Everything is rendered offline on the same sample clock as the lead part.
function Backing(tl, buffer, score, playShape) {
  const { shapes } = score;
  const rate = buffer.sampleRate,
    len = buffer.length,
    { step, start } = tl;
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1);
  const drums = new Float32Array(len),
    hats = new Float32Array(len),
    rhythm = new Float32Array(len);
  const tau = 2 * Math.PI;
  let seed = 1978;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const timeAt = (i) => Math.round(rate * (start + i * step));
  const changes = tl.rhythmNotes;
  let pos = 0;
  function drum(at, type, level, sec) {
    const duration = Math.min(len - at, Math.floor(rate * sec));
    let prev = 0,
      lo = 0;
    for (let i = 0; i < duration; i++) {
      const t = i / rate,
        noise = random() * 2 - 1;
      const high = noise - prev;
      prev = noise;
      lo += (noise - lo) * 0.6;
      const env = level * Math.min(1, i / 24, (duration - i) / 260);
      if (type === 'hat') {
        hats[at + i] += env * (high * 0.58 + (noise - lo) * 0.61) * Math.exp((-5 * t) / sec);
      } else if (type === 'kick') {
        const cycle = 51 * t + 1.4 * (1 - Math.exp(-60 * t));
        drums[at + i] +=
          env * (Math.sin(tau * cycle) * Math.exp(-15 * t) + 0.38 * noise * Math.exp(-220 * t));
      } else {
        const body =
          Math.sin(tau * (181 * t + 0.33 * (1 - Math.exp(-85 * t)))) +
          0.32 * Math.sin(tau * 333 * t);
        drums[at + i] +=
          env * (0.54 * body * Math.exp(-23 * t) + (lo + 0.23 * high) * Math.exp(-16 * t));
      }
    }
  }
  function bass(at, midi, beats, level) {
    const f = 440 * 2 ** ((midi - 69) / 12);
    const count = Math.min(len - at, Math.floor(rate * beats * step));
    for (let i = 0; i < count; i++) {
      const t = i / rate,
        x = tau * f * (t + 0.00065 * (1 - Math.exp(-46 * t)));
      const tail = Math.min(1, (count - i) / 950);
      drums[at + i] +=
        level *
        Math.min(1, i / 120) *
        tail *
        Math.exp(-2.35 * t) *
        (Math.sin(x) +
          0.48 * Math.sin(2 * x) +
          0.28 * Math.exp(-6 * t) * Math.sin(3 * x) +
          0.19 * Math.exp(-10 * t) * Math.sin(5 * x));
    }
  }
  if (start > 0.45) {
    drum(0, 'hat', 0.057, 0.12);
    drum(Math.round(start * rate * 0.5), 'hat', 0.064, 0.18);
    drum(Math.round(start * rate * 0.76), 'snare', 0.065, 0.11);
  }
  const count = Math.round((tl.duration - start) / step);
  for (let i = 0; i < count; i += 2) {
    while (pos + 1 < changes.length && changes[pos + 1].index <= i) pos++;
    const chord = shapes[changes[pos].chord],
      bar = Math.floor(i / 16),
      tick = i % 16;
    const at = timeAt(i),
      upbeat = i % 4 === 2;
    const loose = at + Math.floor((0.002 + random() * 0.006 + (upbeat ? 0.006 : 0)) * rate);
    const last = i >= count - 8;
    if (i === 0 || (bar % 8 === 0 && !tick)) drum(at, 'hat', 0.087, 1.12);
    if (last && tick > 8) continue;
    drum(loose, 'hat', upbeat ? 0.052 : 0.083, tick === 14 && bar % 2 === 1 ? 0.28 : 0.114);
    if (tick === 0 || tick === 8 || (tick === 10 && bar % 2) || (tick === 6 && bar % 2 === 0))
      drum(at, 'kick', tick % 8 === 0 ? 0.3 : 0.19, 0.27);
    if (tick === 4 || tick === 12) drum(loose, 'snare', 0.29, 0.36);
    if (bar % 4 === 3 && tick === 14) drum(loose, 'snare', 0.12, 0.17);
    if (tick % 8 === 0) {
      bass(at, chord.root, last ? 7.9 : 5.15, 0.24);
    } else if (tick % 8 === 6) bass(loose, chord.root + (tick === 6 ? 7 : 12), 1.8, 0.145);
    if (last) drum(at, 'hat', 0.067, 0.8);
  }
  // Keep the same amp, gain and pan throughout. A string stops ringing
  // when the next stroke reaches it, instead of gating the whole chord.
  for (const [i, n] of changes.entries()) {
    const next = changes[i + 1];
    const gap = (next?.time ?? tl.duration) - n.time;
    const connected =
      next &&
      !n.stroke.startsWith('mute') &&
      next.chord === n.chord &&
      gap <= n.hold * step + 0.025;
    const duration = Math.min(tl.duration - n.time, connected ? gap + 0.023 : n.length);
    playShape(rhythm, Math.round(rate * n.time), n, duration, 'cherry');
  }
  // Close guitar slightly right, room reflections on the opposite side.
  for (let i = 0; i < len; i++) {
    const lead = left[i],
      center = drums[i] * 0.74;
    const room = i > 863 ? rhythm[i - 863] : 0;
    const fade = 0.94 * Math.min(1, (len - i) / 9600);
    left[i] =
      fade *
      Math.tanh(1.42 * (center + lead * 0.92 + rhythm[i] * 0.51 + room * 0.2 + hats[i] * 0.91));
    right[i] =
      fade *
      Math.tanh(1.42 * (center + lead * 0.84 + rhythm[i] * 0.72 + room * 0.11 + hats[i] * 0.63));
  }
}
if (typeof module !== 'undefined') module.exports = Backing;
