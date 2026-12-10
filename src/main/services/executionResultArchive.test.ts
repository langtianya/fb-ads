import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import type { TaskResult } from '../../shared/types.js';
import {
  appendExecutionResultsJsonl,
  buildExecutionResultArchivePath,
  resolveExecutionResultArchiveRoot
} from './executionResultArchive.js';

describe('buildExecutionResultArchivePath', () => {
  it('writes dated result jsonl files directly under the archive root', () => {
    const rootDir = resolveExecutionResultArchiveRoot({
      packaged: false,
      execPath: 'D:/work/app/app.exe',
      cwd: 'D:/work/app'
    });

    expect(buildExecutionResultArchivePath(rootDir, new Date('2026-06-25T07:30:00.000Z'))).toBe(
      join('D:/work/app', 'execution-results', 'fb-ads-results-2026-06-25.jsonl')
    );
  });
});

describe('appendExecutionResultsJsonl', () => {
  it('appends each execution result as one jsonl line for the same day', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'fb-ads-results-'));
    const firstResult = buildResult('task-1', '120-new-1');
    const secondResult = buildResult('task-2', '120-new-2');
    const firstArchiveDate = new Date('2026-06-25T08:00:00.000Z');
    const secondArchiveDate = new Date('2026-06-25T09:00:00.000Z');

    try {
      const firstPath = await appendExecutionResultsJsonl(rootDir, [firstResult], {
        now: () => firstArchiveDate
      });
      const secondPath = await appendExecutionResultsJsonl(rootDir, [secondResult], {
        now: () => secondArchiveDate
      });

      expect(secondPath).toBe(firstPath);
      const lines = (await readFile(firstPath, 'utf8')).trim().split('\n');
      expect(lines.map((line) => JSON.parse(line))).toEqual([
        {
          archivedAt: formatExpectedLocalDateTime(firstArchiveDate),
          ...firstResult,
          startedAt: formatExpectedLocalDateTime(new Date(firstResult.startedAt)),
          finishedAt: formatExpectedLocalDateTime(new Date(firstResult.finishedAt))
        },
        {
          archivedAt: formatExpectedLocalDateTime(secondArchiveDate),
          ...secondResult,
          startedAt: formatExpectedLocalDateTime(new Date(secondResult.startedAt)),
          finishedAt: formatExpectedLocalDateTime(new Date(secondResult.finishedAt))
        }
      ]);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });
});

function buildResult(taskId: string, newObjectId: string): TaskResult {
  return {
    taskId,
    index: 1,
    accountId: 'act_123',
    status: 'success',
    sourceName: 'source',
    sourceId: '120-source',
    newObjectId,
    completedSteps: 'Ads Manager 网页复制、配置与发布',
    failedStep: '',
    errorMessage: '',
    suggestedAction: '',
    manualReview: false,
    startedAt: '2026-06-25T07:59:00.000Z',
    finishedAt: '2026-06-25T08:00:00.000Z'
  };
}

function formatExpectedLocalDateTime(date: Date): string {
  const pad = (value: number, length = 2) => String(value).padStart(length, '0');
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
  ].join(' ');
}
