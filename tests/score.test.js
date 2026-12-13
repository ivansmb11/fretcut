const test = require('node:test');
const assert = require('node:assert/strict');
const Score = require('../src/score.js');
const RiffImport = require('../src/import.js');

test('the three demos survive a save and reopen with identical timing', () => {
  for (let i = 0; i < 3; i++) {
    const p = Score.preset(i);
    const copy = Score.validate(JSON.parse(JSON.stringify(p)));
    assert.deepEqual(p, copy);
    const { start, step, duration, notes } = Score.timeline(p);
    assert.equal(p.steps.length, 64);
    assert.equal(start, 1);
    assert.equal(duration, 1 + 64 * step);
    assert.equal(Score.locate(notes, 0), -1);
    for (let j = 0; j < notes.length; j++) {
      assert.equal(Score.locate(notes, notes[j].time), j);
      assert.ok(notes[j].length <= step * 4);
    }
    p.intro = false;
    assert.equal(Score.timeline(p).notes[0].time, 0);
  }
});
test('parse two-digit and muted notes without collapsing the grid', () => {
  const text = 'G|--------12------|\nD|----x-------7---|\nA|5---------------|\nE|----------------|';
  const steps = Score.parseTab(text, 8);
  assert.equal(steps.length, 32);
  assert.equal(steps[0].string, 2);
  assert.equal(steps[8].fret, 'x');
  assert.equal(steps[16].fret, 12);
  assert.equal(steps[24].fret, 7);
  assert.equal(Score.parseTab(text + '\n\n' + text).length, 32);
});
test('invalid tab and broken project inputs fail before replacing the active project', () => {
  assert.throws(() => Score.parseTab('G|3--|\nD|---|\nA|---|\nE|5--|'), /one string/);
  assert.throws(() => Score.parseTab('G|--|\nD|----|\nA|---|\nE|3--|'), /same number/);
  assert.throws(() => Score.parseTab('G|---|\nD|---|\nA|---|\nE|22-|'), /from 0/);
  const p = Score.preset(0);
  p.steps[2] = { fret: 21, string: 4, tech: '' };
  assert.throws(() => Score.validate(p));
  assert.throws(() => Score.validate({ ...Score.preset(0), tempo: 0 }));
});
test('read MIDI tick spacing, tempo, note-on running status and low-string assignment', () => {
  const track = [
    0, 255, 81, 3, 9, 137, 104, 0, 192, 33, 0, 144, 28, 100, 0x83, 96, 33, 110, 120, 35, 80, 0, 255,
    47, 0,
  ];
  const data = Uint8Array.from([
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
  const { steps, tempo } = RiffImport.midi(data.buffer);
  assert.equal(tempo, 96);
  assert.equal(steps[0].string, 3);
  assert.equal(steps[0].fret, 0);
  assert.equal(Score.openMidi[steps[4].string] + steps[4].fret, 33);
  assert.equal(Score.openMidi[steps[5].string] + steps[5].fret, 35);
  assert.throws(() => RiffImport.midi(data.slice(0, -5).buffer));
});
test('pitch detection respects the start offset and handles silence, harmonics and fast bass notes', () => {
  const pitches = [28, 33, 35, 40, 43, 45, 47, 50, 52, 55, 57, 59, 61, 63, 38, 36];
  const rate = 48000,
    pcm = new Float32Array(3 * rate);
  pitches.forEach((m, i) => {
    const freq = 440 * 2 ** ((m - 69) / 12);
    for (let j = 0; j < 6000; j++) {
      const x = (2 * Math.PI * freq * j) / rate;
      pcm[rate + i * 6000 + j] = 0.56 * Math.sin(x) + 0.32 * Math.sin(x * 2);
    }
  });
  const steps = RiffImport.detect(pcm, 1, 120, 16);
  assert.deepEqual(
    steps.map((n) => n && Score.openMidi[n.string] + n.fret),
    pitches,
  );
  assert.throws(() => RiffImport.detect(pcm, 0, 120, 8), /No clear/);
});
