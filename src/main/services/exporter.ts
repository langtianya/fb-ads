import { writeFile } from 'node:fs/promises';
import { utils, write } from 'xlsx';
import type { TaskResult } from '../../shared/types.js';

const CSV_COLUMNS: Array<keyof TaskResult> = [
  'taskId',
  'index',
  'accountId',
  'status',
  'sourceName',
  'sourceId',
  'newObjectId',
  'completedSteps',
  'failedStep',
  'errorMessage',
  'suggestedAction',
  'manualReview',
  'startedAt',
  'finishedAt'
];

export function resultsToCsv(results: TaskResult[]): string {
  const header = CSV_COLUMNS.join(',');
  const rows = results.map((result) => CSV_COLUMNS.map((column) => escapeCsv(result[column])).join(','));
  return [header, ...rows].join('\n');
}

export async function writeResultsCsv(filePath: string, results: TaskResult[]): Promise<void> {
  await writeFile(filePath, resultsToCsv(results), 'utf8');
}

export async function writeResultsJson(filePath: string, results: TaskResult[]): Promise<void> {
  await writeFile(filePath, JSON.stringify(results, null, 2), 'utf8');
}

export function resultsToXlsxBuffer(results: TaskResult[]): Buffer {
  const workbook = utils.book_new();
  const resultRows = results.map((result) => ({
    任务ID: result.taskId,
    序号: result.index,
    广告账户: result.accountId,
    状态: result.status,
    源对象名称: result.sourceName,
    源对象ID: result.sourceId,
    新对象ID: result.newObjectId,
    已完成阶段: result.completedSteps,
    失败阶段: result.failedStep,
    错误信息: result.errorMessage,
    建议操作: result.suggestedAction,
    需人工处理: result.manualReview ? '是' : '否',
    开始时间: result.startedAt,
    完成时间: result.finishedAt
  }));
  const summaryRows = buildSummaryRows(results);

  utils.book_append_sheet(workbook, utils.json_to_sheet(resultRows), '执行结果');
  utils.book_append_sheet(workbook, utils.json_to_sheet(summaryRows), '汇总');

  return write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export async function writeResultsXlsx(filePath: string, results: TaskResult[]): Promise<void> {
  await writeFile(filePath, resultsToXlsxBuffer(results));
}

function escapeCsv(value: unknown): string {
  const text = String(value ?? '');
  if (!/[",\n\r]/.test(text)) {
    return text;
  }
  return `"${text.replaceAll('"', '""')}"`;
}

function buildSummaryRows(results: TaskResult[]): Array<{ 指标: string; 值: number }> {
  return [
    { 指标: '总数', 值: results.length },
    { 指标: '成功', 值: results.filter((result) => result.status === 'success').length },
    { 指标: '失败', 值: results.filter((result) => result.status === 'failed').length },
    { 指标: '跳过', 值: results.filter((result) => result.status === 'skipped').length },
    { 指标: '已创建待处理', 值: results.filter((result) => result.status === 'failed' && result.newObjectId).length },
    { 指标: '人工处理', 值: results.filter((result) => result.manualReview).length }
  ];
}
