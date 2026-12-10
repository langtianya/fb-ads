import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import type { MetaApiDebugEntry } from '../../shared/types.js';
import { createMetaApiDebugLogger } from './metaApiDebugLogger.js';

describe('metaApiDebugLogger', () => {
  it('writes only the independent JSONL file and rotates it', () => {
    const directory = mkdtempSync(join(tmpdir(), 'meta-api-debug-'));
    try {
      const logger = createMetaApiDebugLogger({ logDirectory: directory, maxFileBytes: 300, maxFiles: 2 });
      logger.write(buildEntry('one'));
      logger.write(buildEntry('two'));
      expect(readFileSync(join(directory, 'meta-api-debug.log'), 'utf8')).toContain('two');
      expect(readFileSync(join(directory, 'meta-api-debug.log.1'), 'utf8')).toContain('one');
      expect(() => readFileSync(join(directory, 'combined.log'), 'utf8')).toThrow();
      expect(() => readFileSync(join(directory, 'error.log'), 'utf8')).toThrow();
    } finally { rmSync(directory, { recursive: true, force: true }); }
  });
});

function buildEntry(id: string): MetaApiDebugEntry {
  return { id, sequence: 1, attempt: 1, tokenContext: 'user', startedAt: '', finishedAt: '', durationMs: 1, method: 'GET', path: '/v25.0/me', url: 'https://graph.facebook.com/v25.0/me', requestHeaders: {}, requestPayload: {}, status: 200, statusText: 'OK', responseHeaders: {}, responseBody: { id }, networkError: '' };
}
