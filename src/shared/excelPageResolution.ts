import type { ExcelAccountRow } from './excelBatch.js';
import type { CreateAdPagePermissionIssue, FacebookPageAsset } from './types.js';

/** Resolve identity before checking tasks: a denied ID must not switch to a namesake. */
export function resolveExcelPages(rows: ExcelAccountRow[], pages: FacebookPageAsset[]): {
  rows: ExcelAccountRow[];
  pagePermissionIssues: CreateAdPagePermissionIssue[];
} {
  const pagePermissionIssues: CreateAdPagePermissionIssue[] = [];
  const resolved = rows.map(row => {
    let page = pages.find(candidate => candidate.id === row.pageId.trim());
    let message = '';
    if (!page) {
      const matches = row.pageName.trim()
        ? pages.filter(candidate => candidate.name.trim() === row.pageName.trim()) : [];
      if (matches.length === 1) page = matches[0];
      else message = matches.length > 1
        ? `存在多个名为 ${row.pageName} 的 Page，请手动选择目标 Page`
        : `当前授权的 Page 列表未找到 ${row.pageName || row.pageId || '目标主页'}，请查询资产并手动选择`;
    }
    const pageId = page?.id ?? '';
    if (page && !page.tasks.includes('ADVERTISE')) message = `当前授权主体没有 Page ${page.id} 的 ADVERTISE 任务权限`;
    if (message) pagePermissionIssues.push({ accountId: row.accountId, pageId, message: `${row.accountId}：${message}` });
    return { ...row, pageId, pageName: page?.name ?? row.pageName };
  });
  return { rows: resolved, pagePermissionIssues };
}
