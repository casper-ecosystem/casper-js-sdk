'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { parseVersion, main } = require('./check-node-version-drift');

test('reads the version a node reports', () => {
  assert.deepEqual(parseVersion('2.1.1-4bb15d5e0'), [2, 1, 1]);
  assert.deepEqual(parseVersion('2.2.2'), [2, 2, 2]);
});

test('refuses a build_version carrying anything but a version and build id', () => {
  for (const raw of [
    '2.1.1-abc`](https://example.com)',
    '2.1.1\n::error::x',
    '2.1.1 **bold**',
    ' 2.1.1',
    '2.1',
    '',
    undefined,
    null,
    211
  ]) {
    assert.equal(parseVersion(raw), null, JSON.stringify(raw));
  }
});

test('importing the module makes no network call and does not exit', () => {
  const run = spawnSync(
    process.execPath,
    [
      '-e',
      `globalThis.fetch = () => { console.log('fetch called'); return new Promise(() => {}); };
       require(${JSON.stringify(require.resolve('./check-node-version-drift'))});
       console.log('loaded');`
    ],
    { encoding: 'utf8' }
  );
  assert.equal(run.stdout, 'loaded\n');
  assert.equal(run.status, 0);
});

test('an unparseable build_version is logged quoted, so it cannot start a workflow command', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({ result: { build_version: '2.1.1\n::error::x' } })
  }));
  const logged = t.mock.method(console, 'error', () => {});

  assert.equal(await main(), 2);
  const lines = logged.mock.calls.flatMap(call => call.arguments.map(String));
  assert.ok(lines.length > 0);
  for (const line of lines) {
    assert.doesNotMatch(line, /\n/, line);
    assert.doesNotMatch(line, /^::/, line);
  }
});
