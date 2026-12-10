import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { MetaApiDebugEntry } from '../../shared/types.js';
import { DEFAULT_MAX_FILE_BYTES, DEFAULT_MAX_FILES } from './fileLogger.js';

export interface MetaApiDebugLogger {
  write(entry: MetaApiDebugEntry): void;
}

export function createMetaApiDebugLogger(options: {
  logDirectory: string;
  maxFileBytes?: number;
  maxFiles?: number;
}): MetaApiDebugLogger {
  const filePath = join(options.logDirectory, 'meta-api-debug.log');
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  try {
    mkdirSync(options.logDirectory, { recursive: true });
    appendFileSync(filePath, '', 'utf8');
  } catch (error) {
    console.error('初始化 Meta API 调试日志失败:', error);
  }
  return {
    write(entry) {
      try {
        const line = `${JSON.stringify(entry)}\n`;
        if (existsSync(filePath) && statSync(filePath).size + Buffer.byteLength(line) > maxFileBytes) {
          rotate(filePath, maxFiles);
        }
        appendFileSync(filePath, line, 'utf8');
      } catch (error) {
        console.error('写入 Meta API 调试日志失败:', error);
      }
    }
  };
}

function rotate(filePath: string, maxFiles: number): void {
  if (maxFiles <= 1) {
    rmSync(filePath, { force: true });
    return;
  }
  rmSync(`${filePath}.${maxFiles - 1}`, { force: true });
  for (let index = maxFiles - 2; index >= 1; index -= 1) {
    const source = `${filePath}.${index}`;
    if (existsSync(source)) renameSync(source, `${filePath}.${index + 1}`);
  }
  renameSync(filePath, `${filePath}.1`);
}
