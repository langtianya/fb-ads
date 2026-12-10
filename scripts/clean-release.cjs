const { rmSync } = require('node:fs');
const { resolve, sep } = require('node:path');

const workspace = resolve(process.cwd());
const target = resolve(workspace, 'release');

if (!target.startsWith(`${workspace}${sep}`)) {
  throw new Error(`Refusing to clean outside workspace: ${target}`);
}

rmSync(target, { recursive: true, force: true });
