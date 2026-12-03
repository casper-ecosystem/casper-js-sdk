'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseVersion } = require('./check-node-version-drift');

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
