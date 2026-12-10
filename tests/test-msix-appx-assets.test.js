import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

const appxAssetDir = new URL('../appx/', import.meta.url);

const requiredAssets = [
  'Square44x44Logo.png',
  'Square150x150Logo.png',
  'Wide310x150Logo.png',
  'StoreLogo.png'
];

const electronDefaultAssetHashes = new Set([
  '8BAC33B74A3C76F3',
  'B6D709BA362DF5EB',
  'F93FBE8780CFE89A',
  'EBDA946CECC7A2B3'
]);

function sha256Prefix(fileUrl) {
  return createHash('sha256').update(readFileSync(fileUrl)).digest('hex').toUpperCase().slice(0, 16);
}

describe('Microsoft Store AppX assets', () => {
  it('provides product tile images instead of Electron defaults', () => {
    for (const asset of requiredAssets) {
      const fileUrl = new URL(asset, appxAssetDir);

      expect(existsSync(fileUrl), `${asset} must exist in appx assets`).toBe(true);
      expect(electronDefaultAssetHashes.has(sha256Prefix(fileUrl)), `${asset} must not be a default Electron asset`).toBe(false);
    }
  });
});
