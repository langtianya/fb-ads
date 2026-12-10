import { appendFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { TaskResult } from '../../shared/types.js';

export interface ExecutionResultArchiveOptions {
  now?: () => Date;
}

export interface ExecutionResultArchiveRootOptions {
  packaged: boolean;
  execPath: string;
  cwd: string;
}

export interface ArchivedTaskResult extends TaskResult {
  archivedAt: string;
}

export function resolveExecutionResultArchiveRoot(options: ExecutionResultArchiveRootOptions): string {
  return options.packaged
    ? join(dirname(options.execPath), 'execution-results')
    : join(options.cwd, 'execution-results');
}

export function buildExecutionResultArchivePath(rootDir: string, date: Date): string {
  const datePart = formatArchiveDate(date);
  return join(rootDir, `fb-ads-results-${datePart}.jsonl`);
}

export async function appendExecutionResultsJsonl(
  rootDir: string,
  results: TaskResult[],
  options: ExecutionResultArchiveOptions = {}
): Promise<string> {
  const now = options.now?.() ?? new Date();
  const filePath = buildExecutionResultArchivePath(rootDir, now);
  if (results.length === 0) {
    return filePath;
  }

  await mkdir(dirname(filePath), { recursive: true });
  const archivedAt = formatArchiveDateTime(now);
  const lines = results
    .map((result): ArchivedTaskResult => toArchivedTaskResult(result, archivedAt))
    .map((result) => JSON.stringify(result))
    .join('\n');
  await appendFile(filePath, `${lines}\n`, 'utf8');
  return filePath;
}

function toArchivedTaskResult(result: TaskResult, archivedAt: string): ArchivedTaskResult {
  return {
    archivedAt,
    ...result,
    startedAt: formatArchiveDateTimeValue(result.startedAt),
    finishedAt: formatArchiveDateTimeValue(result.finishedAt)
  };
}

function formatArchiveDateTimeValue(value: string): string {
  if (!value) {
    return value;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return formatArchiveDateTime(date);
}

function formatArchiveDateTime(date: Date): string {
  const pad = (value: number, length = 2) => String(value).padStart(length, '0');
  return [
    formatArchiveDate(date),
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
  ].join(' ');
}

function formatArchiveDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
