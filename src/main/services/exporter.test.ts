import { describe, expect, it } from 'vitest';
import type { TaskResult } from '../../shared/types.js';
import { read, utils } from 'xlsx';
import { resultsToCsv, resultsToXlsxBuffer } from './exporter.js';

describe('resultsToCsv', () => {
  it('escapes commas and quotes in CSV output', () => {
    const rows: TaskResult[] = [
      {
        taskId: 'task-1',
        index: 1,
        accountId: 'act_123',
        status: 'failed',
        sourceName: '新互动广告系列',
        sourceId: '120',
        newObjectId: '',
        completedSteps: '',
        failedStep: '复制',
        errorMessage: '权限不足, 请检查 "ads_management"',
        suggestedAction: '未创建新对象，请修正错误后重新执行该任务',
        manualReview: true,
        startedAt: '2026-06-09T00:05:00.000Z',
        finishedAt: '2026-06-09T00:05:01.000Z'
      }
    ];

    expect(resultsToCsv(rows)).toContain('"权限不足, 请检查 ""ads_management"""');
  });
});

describe('resultsToXlsxBuffer', () => {
  it('exports current execution results and summary sheets', () => {
    const rows: TaskResult[] = [
      {
        taskId: 'task-1',
        index: 1,
        accountId: 'act_795152830023077',
        status: 'success',
        sourceName: '新互动广告系列',
        sourceId: '120-source',
        newObjectId: '120-new-current',
        completedSteps: '复制、投放配置、广告组/广告',
        failedStep: '',
        errorMessage: '',
        suggestedAction: '',
        manualReview: false,
        startedAt: '2026-06-09T00:05:00.000Z',
        finishedAt: '2026-06-09T00:05:01.000Z'
      }
    ];

    const workbook = read(resultsToXlsxBuffer(rows), { type: 'buffer' });
    const resultRows = utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets['执行结果']);
    const summaryRows = utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets['汇总']);

    expect(workbook.SheetNames).toEqual(['执行结果', '汇总']);
    expect(resultRows).toEqual([
      {
        任务ID: 'task-1',
        序号: 1,
        广告账户: 'act_795152830023077',
        状态: 'success',
        源对象名称: '新互动广告系列',
        源对象ID: '120-source',
        新对象ID: '120-new-current',
        已完成阶段: '复制、投放配置、广告组/广告',
        失败阶段: '',
        错误信息: '',
        建议操作: '',
        需人工处理: '否',
        开始时间: '2026-06-09T00:05:00.000Z',
        完成时间: '2026-06-09T00:05:01.000Z'
      }
    ]);
    expect(summaryRows).toEqual([
      { 指标: '总数', 值: 1 },
      { 指标: '成功', 值: 1 },
      { 指标: '失败', 值: 0 },
      { 指标: '跳过', 值: 0 },
      { 指标: '已创建待处理', 值: 0 },
      { 指标: '人工处理', 值: 0 }
    ]);
  });
});
