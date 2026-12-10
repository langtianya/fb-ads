import type { AutomationConfig, ExecutionReport, TaskPreview, TaskResult } from './types.js';

export interface ExcelAccountRow {
  operatorId?: string;
  rowId: string;
  sheetName: string;
  rowNumber: number;
  accountId: string;
  accountName: string;
  userName: string;
  pageId: string;
  pageName: string;
  status: string;
  remark: string;
  issue: string;
}

export function excelAutoSelectAccountIds(rows: ExcelAccountRow[]): string[] {
  const blocked = new Set(rows.filter(row => row.issue || row.status.trim() || row.remark.trim()).map(row => row.accountId));
  return [...new Set(rows.filter(row => !blocked.has(row.accountId)).map(row => row.accountId))];
}
export interface ExcelImportSession {
  operators: ExcelOperator[];
  importId: string;
  fileName: string;
  rows: ExcelAccountRow[];
  issues: string[];
}

export interface ExcelImportQueryResult {
  rows: ExcelAccountRow[];
  accounts: import('./types.js').AdAccountOption[];
  pagePermissionIssues: import('./types.js').CreateAdPagePermissionIssue[];
}
export interface ExcelOperator {
  id: string;
  bmId: string;
  displayName: string;
  sheetName: string;
  rowNumber: number;
  issue: string;
  authorizationProfileId: string;
}
export interface ExcelBatchSelection { rowId: string; config: AutomationConfig }
export interface ExcelBatchRequest {
  importId: string;
  selections: ExcelBatchSelection[];
  simulation: boolean;
}
export interface ExcelBatchPreview extends TaskPreview { planId: string }
export interface ExcelBatchReport extends ExecutionReport {
  batchId: string;
  writebackError: string;
  simulation: boolean;
}
export interface ExcelWritebackResult { filePath: string; error: string }
export interface ExcelDirectWritebackRequest { results: TaskResult[] }
