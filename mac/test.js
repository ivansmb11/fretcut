// Smoke test the installed transport without contacting an AI provider.
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  assert = require('node:assert/strict');
const uuid = randomUUID().toUpperCase();
const tmp = path.join(os.tmpdir(), 'Fretcut-' + uuid);
const draft = {
  title: 'Test',
  bpm: 110,
  instrument: 'cherry',
  bars: 1,
  events: [{ step: 0, string: 2, fret: 10, hold: 4 }],
};
const call = (args) => ['tools/call', { name: 'create_riff', arguments: args }];
const messages = [
  ['initialize', { protocolVersion: '2025-06-18' }],
  ['tools/list', {}],
  call({ ...draft, events: [...draft.events, ...draft.events] }),
  call(draft),
];
fs.mkdirSync(tmp, { mode: 0o700 });
try {
  const input =
    messages
      .map(([method, params], id) => JSON.stringify({ jsonrpc: '2.0', id, method, params }))
      .join('\n') + '\n';
  const run = spawnSync('dist/Fretcut.app/Contents/MacOS/Fretcut', ['--mcp', uuid], {
    input,
    encoding: 'utf8',
    timeout: 5000,
  });
  assert.equal(run.status, 0, run.stderr);
  const results = run.stdout
    .trim()
    .split('\n')
    .map((row) => JSON.parse(row).result);
  assert.equal(results[0].protocolVersion, '2025-06-18');
  assert.equal(results[1].tools[0].name, 'create_riff');
  assert.equal(results[2].isError, true);
  assert.ok(!results[3].isError, JSON.stringify(results[3]));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmp, 'draft.json'))), draft);
  console.log('MCP checks passed.');
} finally {
  fs.rmSync(tmp, { force: true, recursive: true });
}
