const { test } = require('node:test');
const assert = require('node:assert/strict');
const Score = require('../src/score.js');
const Sound = require('../src/sound.js');
const project = require('../src/opening.js')(Score);
const tl = Score.timeline(Score.validate(project));

test('Strums run in opposite directions and the backbeats are muted', () => {
  const first = Score.tones(tl.rhythmNotes[0]);
  assert.deepEqual(
    first.map((t) => t.string),
    [4, 3, 2, 1],
  );
  assert.ok(first.at(-1).delay > 0.045);
  const up = Score.tones(tl.rhythmNotes.find((n) => n.stroke === 'up'));
  assert.deepEqual(
    up.map((t) => t.string),
    [1, 2, 3],
  );
  assert.ok(up.at(-1).delay < first.at(-1).delay);
  for (const n of tl.rhythmNotes) {
    const tones = Score.tones(n);
    assert.ok(
      tones.every((t, i) => t.delay < n.length && (i === 0 || t.delay > tones[i - 1].delay)),
    );
    assert.ok(tones.every((t) => t.dead === n.stroke.startsWith('mute')));
  }
});

test('The rendered stereo rhythm is audible, unclipped and follows the project length', () => {
  global.AudioContext = class {
    createBuffer(numberOfChannels, length, sampleRate) {
      const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
      return { getChannelData: (i) => channels[i], numberOfChannels, length, sampleRate };
    }
  };
  const buf = Sound.mix(tl);
  assert.equal(buf.numberOfChannels, 2);
  assert.equal(buf.length, Math.ceil(48000 * tl.duration));
  for (let i = 0; i < 2; i++) {
    const pcm = buf.getChannelData(i);
    assert.ok(pcm.every((x) => Math.abs(x) < 1));
    assert.ok(Math.abs(pcm.at(-1)) < 0.001);
    for (let j = 0; j < Math.floor(tl.duration); j++)
      assert.ok(pcm.subarray(j * 48000, (j + 1) * 48000).some((x) => Math.abs(x) > 0.05));
  }
});
