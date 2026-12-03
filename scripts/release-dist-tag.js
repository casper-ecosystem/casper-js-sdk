'use strict';

/**
 * Picks the npm dist-tag for a release, so that only a newer stable version moves `latest`
 * and only a prerelease above it moves `next`.
 *
 * Usage: node scripts/release-dist-tag.js [--github-output] <version> <current latest>
 * Prints the dist-tag, or with --github-output the `dist-tag`, `prerelease` and `make-latest`
 * step outputs. Exit 1 when the version is not X.Y.Z / X.Y.Z-<pre> or `latest` is unusable.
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

  const order = compareCore(release.core, latest.core);
  const line = `release-${release.core[0]}.${release.core[1]}`;
  if (release.pre !== undefined) return order > 0 ? 'next' : line;
  if (order === 0) throw new Error(`${version} is already the latest version`);
  return order > 0 ? 'latest' : line;
}

/** The dist-tag plus the matching GitHub Release flags. */
function releaseOutputs(version, currentLatest) {
  const distTag = distTagFor(version, currentLatest);
  return {
    distTag,
    prerelease: parse(version).pre !== undefined,
    makeLatest: distTag === 'latest'
  };
}

module.exports = { distTagFor, releaseOutputs };

if (require.main === module) {
  const args = process.argv.slice(2);
  const githubOutput = args[0] === '--github-output';
  if (githubOutput) args.shift();
  try {
    if (githubOutput) {
      const out = releaseOutputs(args[0], args[1]);
      process.stdout.write(
        `dist-tag=${out.distTag}\nprerelease=${out.prerelease}\nmake-latest=${out.makeLatest}\n`
      );
    } else {
      process.stdout.write(`${distTagFor(args[0], args[1])}\n`);
    }
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
