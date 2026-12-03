'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { distTagFor } = require('./release-dist-tag');

test('a stable version above the current latest becomes latest', () => {
  assert.equal(distTagFor('5.3.2', '5.3.1'), 'latest');
  assert.equal(distTagFor('6.0.0', '5.3.1'), 'latest');
  assert.equal(distTagFor('5.10.0', '5.9.9'), 'latest');
});

test('a prerelease goes to next', () => {
  assert.equal(distTagFor('5.4.0-rc1', '5.3.1'), 'next');
  assert.equal(distTagFor('5.0.16-beta2', '5.3.1'), 'next');
  assert.equal(distTagFor('6.0.0-beta.1', '5.3.1'), 'next');
});

test('a stable version below the current latest gets its release line', () => {
  assert.equal(distTagFor('5.2.1', '5.3.1'), 'release-5.2');
  assert.equal(distTagFor('4.9.9', '5.3.1'), 'release-4.9');
});

test('the current latest version is refused', () => {
  assert.throws(() => distTagFor('5.3.1', '5.3.1'), /already the latest/);
});

test('a version that is not X.Y.Z or X.Y.Z-<pre> is refused', () => {
  for (const version of [
    'v5.3.2',
    '5.3',
    '5.3.2.1',
    '05.3.2',
    '5.3.2-',
    '5.3.2+build',
    ' 5.3.2',
    '5.3.2\n',
    'latest'
  ]) {
    assert.throws(
      () => distTagFor(version, '5.3.1'),
      /not a release version/,
      JSON.stringify(version)
    );
  }
});

test('an unreadable current latest is refused, not treated as absent', () => {
  for (const latest of ['', undefined, 'garbage']) {
    assert.throws(
      () => distTagFor('5.3.2', latest),
      /current latest/,
      String(latest)
    );
  }
});
