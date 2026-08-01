// Guards the one thing a hand-kept constant always gets wrong: drifting from
// package.json on a release. Runs in prepublishOnly, so a stale User-Agent
// cannot reach npm.
import { readFileSync } from 'node:fs';

const pkgVersion = JSON.parse(readFileSync('package.json', 'utf8')).version;
const source = readFileSync('credentials/WaflyApi.credentials.ts', 'utf8');

const match = source.match(/const PACKAGE_VERSION = '([^']+)'/);
if (!match) {
  console.error('check-version: PACKAGE_VERSION not found in WaflyApi.credentials.ts');
  process.exit(1);
}

if (match[1] !== pkgVersion) {
  console.error(
    `check-version: User-Agent says ${match[1]} but package.json says ${pkgVersion}.\n` +
      `Update PACKAGE_VERSION in credentials/WaflyApi.credentials.ts.`
  );
  process.exit(1);
}

console.log(`check-version: ok (${pkgVersion})`);
