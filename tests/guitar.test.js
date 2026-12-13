const { test } = require('node:test');
const assert = require('node:assert/strict');
const Score = require('../src/score');
const RiffImport = require('../src/import');
const Sound = require('../src/sound');

test('guitar tabs distinguish both E strings and the lead project round-trips', () => {
  const notes = Score.parseTab(
    'e|12------|\nB|--------|\nG|--------|\nD|--------|\nA|--------|\nE|----0---|',
    16,
    'guitar',
  );
  assert.equal(notes[0].string, 0);
  assert.equal(notes[4].string, 5);
  assert.equal(Score.pitchName(Score.tuning('guitar').openMidi[0] + notes[0].fret), 'E5');
  assert.deepEqual(Score.validate(JSON.parse(JSON.stringify(Score.preset(3)))), Score.preset(3));
});
test('a held note stops at the next attack and the last note ends at the clip boundary', () => {
  const p = Score.preset(3);
  p.steps[0].hold = 16;
  const tl = Score.timeline(p);
  assert.equal(tl.notes[0].length, 1.25);
  assert.equal(tl.notes.at(-1).length, 2.5);
  assert.equal(tl.notes.at(-1).time + tl.notes.at(-1).length, tl.duration);
});
function energy(samples) {
  return Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
}
function frequency(samples, start) {
  const a = samples.subarray(start, start + 4800);
  // Estimate pitch by autocorrelation around the fundamental of D4–E4.
  let best = 0,
    score = Infinity;
  for (let lag = 128; lag <= 178; lag++) {
    let diff = 0;
    for (let i = 0; i < 4500; i++) diff += (a[i] - a[i + lag]) ** 2;
    if (diff < score) {
      best = lag;
      score = diff;
    }
  }
  return 48000 / best;
}
test('D4 bends up to E4 and releases, with audible sustain after two seconds', () => {
  const n = { string: 2, fret: 7, hold: 16, bend: 2, release: true };
  const samples = new Float32Array(120000);
  Sound.pluck(samples, 0, n, 2.5, 'guitar');
  assert.equal(Score.expression(n, 0, 2.5), 0);
  assert.equal(Score.expression(n, 1, 2.5), 2);
  assert.equal(Score.expression(n, 2.5, 2.5), 0);
  assert.ok(Math.abs(frequency(samples, 48000) - 329.63) < 2);
  assert.ok(Math.abs(frequency(samples, 115200) - 293.66) < 4);
  assert.ok(energy(samples.slice(96000)) > 0.06);
});
test('MIDI reads note-off lengths, upward bend and release using two-semitone wheel range', () => {
  const track = [
    0, 192, 27, 0, 144, 64, 100, 120, 224, 127, 127, 120, 224, 0, 64, 0x81, 112, 128, 64, 0, 0, 255,
    47, 0,
  ];
  const midi = Uint8Array.from([
    ...Buffer.from('MThd'),
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    1,
    224,
    ...Buffer.from('MTrk'),
    0,
    0,
    0,
    track.length,
    ...track,
  ]);
  const n = RiffImport.midi(midi.buffer, 'guitar').steps[0];
  assert.equal(n.hold, 4);
  assert.equal(n.bend, 2);
  assert.equal(n.release, true);
});
test('each pedal produces a bounded signal, clean bypass is exact, delay extends into rests', () => {
  const source = new Float32Array(48000);
  Sound.pluck(source, 0, { string: 1, fret: 5 }, 0.25, 'guitar');
  const clean = source.slice();
  Sound.pedals(clean, Score.clean, 0.125);
  assert.deepEqual(clean, source);
  for (const name of Object.keys(Score.clean)) {
    const wet = source.slice();
    Sound.pedals(wet, { ...Score.clean, [name]: 50 }, 0.125);
    assert.ok(wet.every((x) => Math.abs(x) <= 1));
    assert.notDeepEqual(source, wet);
    if (name === 'delay') assert.ok(energy(wet.slice(18000, 24000)) > 0.01);
  }
});
test('WAV encodes both channels with the expected sample rate and amplitude', async () => {
  const blob = Sound.wav({
    length: 2,
    numberOfChannels: 2,
    sampleRate: 48000,
    getChannelData: (i) => [1 - i, i],
  });
  const data = new DataView(await blob.arrayBuffer());
  assert.equal(data.getUint32(24, true), 48000);
  assert.equal(data.getUint16(22, true), 2);
  assert.equal(data.getInt16(44, true), 32767);
  assert.equal(data.getInt16(46, true), 0);
  assert.equal(data.getInt16(48, true), 0);
  assert.equal(data.getInt16(50, true), 32767);
});
