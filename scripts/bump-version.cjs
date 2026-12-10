const { resolve } = require('node:path');
const { bumpPackageJsonVersion } = require('./versioning.cjs');

const dryRun = process.argv.includes('--dry-run');
const packageJsonPath = resolve(process.cwd(), 'package.json');

if (dryRun) {
  const { version } = require(packageJsonPath);
  const { bumpPatchVersion } = require('./versioning.cjs');
  console.log(`Version: ${version} -> ${bumpPatchVersion(version)} (dry run)`);
} else {
  const result = bumpPackageJsonVersion(packageJsonPath);
  console.log(`Version: ${result.previous} -> ${result.next}`);
}
