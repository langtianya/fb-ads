const { rmSync } = require('node:fs');
const { resolve } = require('node:path');

rmSync(resolve(process.cwd(), 'dist/main'), { recursive: true, force: true });

