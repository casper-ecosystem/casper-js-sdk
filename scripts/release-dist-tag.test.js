'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { distTagFor, releaseOutputs } = require('./release-dist-tag');

const cli = (...args) =>
  spawnSync(process.execPath, [require.resolve('./release-dist-tag'), ...args], {
    encoding: 'utf8'
  });

test('a stable version above the current latest becomes latest', () => {
  assert.equal(distTagFor('5.3.2', '5.3.1'), 'latest');
  assert.equal(distTagFor('6.0.0', '5.3.1'), 'latest');
  assert.equal(distTagFor('5.10.0', '5.9.9'), 'latest');
});

test('a prerelease above the current latest goes to next', () => {
  assert.equal(distTagFor('5.4.0-rc1', '5.3.1'), 'next');
  assert.equal(distTagFor('6.0.0-beta.1', '5.3.1'), 'next');
});

test('a prerelease at or below the current latest gets its release line', () => {
  assert.equal(distTagFor('5.2.2-rc1', '5.3.1'), 'release-5.2');
  assert.equal(distTagFor('5.0.16-beta2', '5.3.1'), 'release-5.0');
  assert.equal(distTagFor('5.3.1-rc1', '5.3.1'), 'release-5.3');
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

test('the GitHub Release is Latest only for latest and prerelease only for a prerelease', () => {
  assert.deepEqual(releaseOutputs('5.3.2', '5.3.1'), {
    distTag: 'latest',
    prerelease: false,
    makeLatest: true
  });
  assert.deepEqual(releaseOutputs('5.4.0-rc1', '5.3.1'), {
    distTag: 'next',
    prerelease: true,
    makeLatest: false
  });
  assert.deepEqual(releaseOutputs('5.2.1', '5.3.1'), {
    distTag: 'release-5.2',
    prerelease: false,
    makeLatest: false
  });
  assert.deepEqual(releaseOutputs('5.2.2-rc1', '5.3.1'), {
    distTag: 'release-5.2',
    prerelease: true,
    makeLatest: false
  });
});

test('the CLI prints the dist-tag and exits 0', () => {
  const run = cli('5.4.0-rc1', '5.3.1');
  assert.equal(run.status, 0);
  assert.equal(run.stdout, 'next\n');
});

test('the CLI prints step outputs with --github-output', () => {
  const run = cli('--github-output', '5.4.0-rc1', '5.3.1');
  assert.equal(run.status, 0);
  assert.equal(run.stdout, 'dist-tag=next\nprerelease=true\nmake-latest=false\n');
});

test('the CLI exits 1 with an error annotation and no stdout on bad input', () => {
  for (const args of [
    ['v1', '5.3.1'],
    ['5.3.2', ''],
    ['--github-output', '5.3.2', '']
  ]) {
    const run = cli(...args);
    assert.equal(run.status, 1, JSON.stringify(args));
    assert.equal(run.stdout, '', JSON.stringify(args));
    assert.match(run.stderr, /^::error::/, JSON.stringify(args));
  }
});
