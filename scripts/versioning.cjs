const { readFileSync, writeFileSync } = require('node:fs');

function bumpPatchVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!match) {
    throw new Error(`Unsupported version format: ${version}`);
  }

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]) + 1;
  return `${major}.${minor}.${patch}`;
}

function bumpPackageJsonVersion(packageJsonPath) {
  const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
  const previous = packageJson.version;
  const next = bumpPatchVersion(previous);
  packageJson.version = next;
  writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
  return { previous, next };
}

module.exports = {
  bumpPackageJsonVersion,
  bumpPatchVersion
};
