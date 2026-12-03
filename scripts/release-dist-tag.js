'use strict';

/**
 * Picks the npm dist-tag for a release, so that only a newer stable version moves `latest`.
 *
 * Usage: node scripts/release-dist-tag.js <version> <current latest>
 * Prints the dist-tag. Exit 1 when the version is not X.Y.Z / X.Y.Z-<pre> or `latest` is unusable.
 */

const RELEASE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?$/;

function parse(version) {
  const match = typeof version === 'string' ? RELEASE.exec(version) : null;
  if (!match) return null;
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    pre: match[4]
  };
}

function compareCore(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

function distTagFor(version, currentLatest) {
  const release = parse(version);
  if (!release)
    throw new Error(`${JSON.stringify(version)} is not a release version`);
  const latest = parse(currentLatest);
  if (!latest)
    throw new Error(
      `cannot read the current latest version: ${JSON.stringify(currentLatest)}`
    );
  if (release.pre !== undefined) return 'next';

  const order = compareCore(release.core, latest.core);
  if (order === 0) throw new Error(`${version} is already the latest version`);
  return order > 0 ? 'latest' : `release-${release.core[0]}.${release.core[1]}`;
}

module.exports = { distTagFor };

if (require.main === module) {
  try {
    process.stdout.write(`${distTagFor(process.argv[2], process.argv[3])}\n`);
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
