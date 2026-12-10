import type { AutomationConfig } from '../../../shared/types.js';
import type { ExcelAccountRow, ExcelImportQueryResult } from '../../../shared/excelBatch.js';
import { resolveExcelPages } from '../../../shared/excelPageResolution.js';
import type { AuthorizationProfiles } from '../authorizationProfiles.js';
import type { MetaApiRuntime } from '../metaApiRuntime.js';

export async function queryImportedAccounts(rows: ExcelAccountRow[], config: AutomationConfig,
  profiles: AuthorizationProfiles, assets: MetaApiRuntime['assets']): Promise<ExcelImportQueryResult> {
  const result: ExcelImportQueryResult = { rows: rows.map(row => ({ ...row })), accounts: [], pagePermissionIssues: [] };
  const normalize = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  const users = [...new Set(rows.filter(row => !row.issue).map(row => normalize(row.userName)))];
  for (const user of users) {
    const group = result.rows.filter(row => !row.issue && normalize(row.userName) === user);
    try {
      const runtime = await profiles.forUser(config, group[0]!.userName);
      const accounts = await assets.listAdAccounts(runtime);
      const allowed = new Set(group.map(row => row.accountId.replace(/^act_/, '')));
      result.accounts.push(...accounts.filter(account => allowed.has(account.id.replace(/^act_/, ''))));
      const available = new Set(accounts.map(account => account.id.replace(/^act_/, '')));
      for (const row of group) {
        if (!available.has(row.accountId.replace(/^act_/, ''))) row.issue = `用户 ${row.userName} 无权访问该广告账户`;
      }
      const pages = await assets.listPages(runtime);
      const resolved = resolveExcelPages(group, pages);
      for (const row of resolved.rows) Object.assign(result.rows.find(item => item.rowId === row.rowId)!, row);
      result.pagePermissionIssues.push(...resolved.pagePermissionIssues);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      for (const row of group) row.issue ||= `用户 ${row.userName || '未填写'} 查询失败：${message}`;
    }
  }
  return result;
}
