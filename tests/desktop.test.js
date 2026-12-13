const test = require('node:test');
const assert = require('node:assert/strict');
const Score = require('../src/score.js');
const openingSong = require('../src/opening.js');
const fromDraft = require('../src/desktop.js');
const song = {
  title: 'Take',
  bars: 2,
  bpm: 120,
  instrument: 'cherry',
  events: [
    { step: 0, string: 2, fret: 10, vibrato: true, hold: 8 },
    { step: 10, string: 3, fret: 7, slideFrom: 9 },
    { step: 16, string: 1, fret: 0, chord: 'C', stroke: 'up' },
  ],
  pedals: { drive: 14 },
};
test('An assistant draft maps string 1 to high E, preserves strokes and has an exact duration', () => {
  const project = fromDraft(Score, song);
  assert.equal(project.steps[0].string, 1);
  assert.equal(project.steps[0].hold, 8);
  assert.equal(project.steps[10].slideFrom, 9);
  assert.equal(project.steps[16].stroke, 'up');
  assert.equal(project.pedals.drive, 14);
  assert.equal(Score.timeline(project).duration, 4);
});
test('Reject invalid drafts without mutating the editor', () => {
  for (const invalid of [
    { step: 0, string: 1, fret: 5 },
    { step: 32, string: 2, fret: 5 },
    { step: 1, string: 7, fret: 3 },
    { step: 1, string: 1, fret: 30 },
  ]) {
    assert.throws(() => fromDraft(Score, { ...song, events: [...song.events, invalid] }));
  }
});
test('Opening composition round trips, with slide, vibrato and full rhythm section', () => {
  const project = openingSong(Score);
  assert.deepEqual(Score.validate(JSON.parse(JSON.stringify(project))), project);
  const tl = Score.timeline(project);
  assert.equal(tl.notes[0].fret, 10);
  assert.ok(tl.notes.some((n) => n.slideFrom != null));
  assert.ok(tl.notes[0].vibrato);
  assert.ok(tl.rhythmNotes.some((n) => n.stroke === 'up'));
  assert.ok(tl.rhythmNotes.some((n) => n.stroke === 'down'));
});
