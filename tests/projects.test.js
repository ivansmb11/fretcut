const { test } = require('node:test');
const assert = require('node:assert/strict');
const score = require('../src/score');
const { blankProject, filterProjects, projectStore } = require('../src/projects');
const fromDraft = require('../src/desktop');

test('New projects do not inherit notes or effects from an existing song', () => {
  const input = { name: '  Mar  ', instrument: 'jazz', bpm: 89, bars: 5 };
  const song = blankProject(score, input);
  assert.equal(song.title, 'Mar');
  assert.equal(song.bass, 'jazz');
  assert.equal(song.tempo, 89);
  assert.equal(song.steps.length, 80);
  assert.deepEqual(song.pedals, score.clean);
  assert.equal(score.timeline(song).notes.length, 0);
  assert.ok(!song.accompaniment);
  assert.throws(() => blankProject(score, { ...input, bars: 129 }));
});
test('Recent project search understands accents, title and artist and preserves original data', () => {
  const rows = [
    { updated: 1, song: { title: 'Música', artist: 'Aurora' } },
    { updated: 5, song: { title: 'Noche', artist: 'Música' } },
  ];
  assert.deepEqual(filterProjects(rows, ' MUSICA '), [rows[1], rows[0]]);
  assert.deepEqual(filterProjects(rows, 'Auror'), [rows[0]]);
  assert.equal(filterProjects(rows, 'demo').length, 0);
  assert.equal(rows[0].song.title, 'Música');
});
test('Drafts with nullable Codex fields become playable projects', () => {
  const project = fromDraft(score, {
    title: 'Azul',
    instrument: 'cherry',
    bpm: 100,
    bars: 2,
    pedals: { drive: 5, reverb: 9, delay: 0, chorus: 12 },
    events: [
      {
        step: 0,
        string: 1,
        fret: 8,
        hold: 6,
        chord: null,
        stroke: null,
        release: null,
        slideFrom: null,
        vibrato: null,
        bend: null,
      },
      {
        step: 16,
        string: 3,
        fret: 10,
        hold: 4,
        chord: null,
        stroke: null,
        release: true,
        slideFrom: 8,
        bend: 1,
        vibrato: true,
      },
    ],
  });
  assert.deepEqual(project.steps[0], { string: 0, fret: 8, hold: 6, tech: '' });
  assert.equal(score.timeline(project).notes.length, 2);
  assert.equal(project.steps[16].bend, 1);
});
test('Local store isolates audio, keeps it on edits, and removes only the chosen project', async () => {
  const songs = new Map(),
    clips = new Map();
  const db = {
    open() {
      const req = {
        result: {
          transaction() {
            const tx = {
              objectStore(key) {
                const map = key === 'songs' ? songs : clips;
                return {
                  put: (value, id) => map.set(id || value.id, value),
                  get: (id) => ({ result: map.get(id) }),
                  getAll: () => ({ result: [...map.values()] }),
                  delete: (id) => map.delete(id),
                };
              },
            };
            queueMicrotask(() => tx.oncomplete());
            return tx;
          },
        },
      };
      queueMicrotask(() => req.onsuccess());
      return req;
    },
  };
  const lib = projectStore(db);
  await lib.write({ id: '1' }, 'intro');
  await lib.write({ id: '2' }, 'lead');
  await lib.write({ id: '1', name: 'take 2' });
  assert.equal(await lib.audio('1'), 'intro');
  await lib.remove('1');
  assert.equal(await lib.audio('1'), undefined);
  assert.equal(await lib.audio('2'), 'lead');
  assert.deepEqual(await lib.list(), [{ id: '2' }]);
  await lib.write({ id: '2' }, null);
  assert.equal(await lib.audio('2'), undefined);
});
