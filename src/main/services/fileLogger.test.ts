import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createFileLogger,
  redactSensitive,
  resolveLogDirectory
} from './fileLogger.js';

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('fileLogger', () => {
  it('creates combined.log and error.log when the logger is initialized', () => {
    const logDirectory = createTemporaryDirectory();

    createFileLogger({ logDirectory });

    expect(existsSync(join(logDirectory, 'combined.log'))).toBe(true);
    expect(existsSync(join(logDirectory, 'error.log'))).toBe(true);
  });

  it('writes packaged logs beside the executable and development logs below cwd', () => {
    const execPath = join('C:', 'apps', 'Facebook广告自动化.exe');
    const cwd = join('D:', 'work', 'fb-ads');

    expect(resolveLogDirectory({ packaged: true, execPath, cwd })).toBe(join(dirname(execPath), 'logs'));
    expect(resolveLogDirectory({ packaged: false, execPath, cwd })).toBe(join(cwd, 'logs'));
  });

  it('redacts sensitive object fields and text credentials', () => {
    const redactedObject = redactSensitive({
      accessToken: 'access-value',
      metaApp: {
        appSecret: 'meta-app-secret'
      },
      nested: {
        password: 'password-value',
        harmless: 'visible'
      }
    });
    const redactedText = redactSensitive(
      'Authorization: Bearer bearer-value appSecret=secret-value cookie: cookie-value'
    );
    const redactedJsonText = redactSensitive(
      '{"accessToken":"json-access-value","password":"json-password-value"}'
    );

    expect(redactedObject).toEqual({
      accessToken: '[REDACTED]',
      metaApp: {
        appSecret: '[REDACTED]'
      },
      nested: {
        password: '[REDACTED]',
        harmless: 'visible'
      }
    });
    expect(redactedText).not.toContain('bearer-value');
    expect(JSON.stringify(redactedObject)).not.toContain('meta-app-secret');
    expect(redactedText).not.toContain('secret-value');
    expect(redactedText).not.toContain('cookie-value');
    expect(redactedText).toContain('[REDACTED]');
    expect(redactedJsonText).not.toContain('json-access-value');
    expect(redactedJsonText).not.toContain('json-password-value');
  });

  it('writes all logs to combined.log and only errors to error.log', () => {
    const logDirectory = createTemporaryDirectory();
    const logger = createFileLogger({
      logDirectory,
      captureLocation: () => 'src/main/example.ts:7'
    });

    logger.info('应用启动', { version: '1.2.3', accessToken: 'hidden-token' });
    logger.warning('任务等待');
    logger.error(new Error('执行失败'));

    const combined = readFileSync(join(logDirectory, 'combined.log'), 'utf8');
    const errors = readFileSync(join(logDirectory, 'error.log'), 'utf8');

    expect(combined).toContain('[INFO] [src/main/example.ts:7] 应用启动');
    expect(combined).toContain('[WARNING] [src/main/example.ts:7] 任务等待');
    expect(combined).toContain('[ERROR] [src/main/example.ts:7] 执行失败');
    expect(combined).toContain('"accessToken":"[REDACTED]"');
    expect(combined).not.toContain('hidden-token');
    expect(errors).toContain('执行失败');
    expect(errors).not.toContain('应用启动');
  });

  it('rotates before the next line exceeds the limit and retains five files including the current file', () => {
    const logDirectory = createTemporaryDirectory();
    const logger = createFileLogger({
      logDirectory,
      maxFileBytes: 100,
      maxFiles: 5,
      captureLocation: () => 'src/main/example.ts:7'
    });
    const combinedPath = join(logDirectory, 'combined.log');
    writeFileSync(combinedPath, 'current-old'.repeat(10), 'utf8');
    for (let index = 1; index <= 4; index += 1) {
      writeFileSync(`${combinedPath}.${index}`, `archive-${index}`, 'utf8');
    }

    logger.info('new-current');

    expect(readFileSync(combinedPath, 'utf8')).toContain('new-current');
    expect(readFileSync(`${combinedPath}.1`, 'utf8')).toContain('current-old');
    expect(readFileSync(`${combinedPath}.4`, 'utf8')).toContain('archive-3');
    expect(() => readFileSync(`${combinedPath}.5`, 'utf8')).toThrow();
  });

  it('still appends the current log entry when rotation fails', () => {
    const logDirectory = createTemporaryDirectory();
    const logger = createFileLogger({
      logDirectory,
      maxFileBytes: 100,
      maxFiles: 2,
      captureLocation: () => 'src/main/example.ts:7'
    });
    const combinedPath = join(logDirectory, 'combined.log');
    writeFileSync(combinedPath, 'current-old'.repeat(10), 'utf8');
    mkdirSync(`${combinedPath}.1`);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    logger.info('new-after-failed-rotation');

    expect(readFileSync(combinedPath, 'utf8')).toContain('new-after-failed-rotation');
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('records the TypeScript caller file and line instead of a compiled JavaScript location', () => {
    const logDirectory = createTemporaryDirectory();

    writeLogFromThisTypeScriptFile(logDirectory);

    const combined = readFileSync(join(logDirectory, 'combined.log'), 'utf8');
    expect(combined).toMatch(/\[src\/main\/services\/fileLogger\.test\.ts:\d+\]/);
    expect(combined).not.toMatch(/dist\/main|\.js:\d+/);
  });
});

function createTemporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'fb-ads-file-logger-'));
  temporaryDirectories.push(directory);
  return directory;
}

function writeLogFromThisTypeScriptFile(logDirectory: string): void {
  createFileLogger({ logDirectory }).info('source-mapped caller');
}
