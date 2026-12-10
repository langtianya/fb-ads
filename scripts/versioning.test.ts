import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { bumpPackageJsonVersion, bumpPatchVersion } = require('./versioning.cjs') as {
  bumpPatchVersion(version: string): string;
  bumpPackageJsonVersion(packageJsonPath: string): { previous: string; next: string };
};

describe('versioning scripts', () => {
  it('increments the patch version', () => {
    expect(bumpPatchVersion('0.1.0')).toBe('0.1.1');
    expect(bumpPatchVersion('1.9.99')).toBe('1.9.100');
  });

  it('updates package.json version and keeps formatted JSON', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fb-ads-version-'));
    const packageJsonPath = join(dir, 'package.json');

    try {
      writeFileSync(packageJsonPath, `${JSON.stringify({ name: 'app', version: '2.3.4' }, null, 2)}\n`);

      const result = bumpPackageJsonVersion(packageJsonPath);
      const nextPackageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as { version: string };

      expect(result).toEqual({ previous: '2.3.4', next: '2.3.5' });
      expect(nextPackageJson.version).toBe('2.3.5');
      expect(readFileSync(packageJsonPath, 'utf8')).toMatch(/\n$/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
