import { describe, expect, it } from 'vitest';
import { resolveExcelPages } from './excelPageResolution.js';
import type { ExcelAccountRow } from './excelBatch.js';

const row: ExcelAccountRow = { rowId: 'r1', sheetName: 'Data', rowNumber: 3, accountId: 'act_1',
  accountName: '', userName: '', pageId: '1246362715217656', pageName: 'Yjjpjyh-07', status: '', remark: '', issue: '' };
const page = { id: row.pageId, name: row.pageName, tasks: ['ADVERTISE'] };

describe('Excel Page resolution', () => {
  it('prefers an exact Graph ID even when names are duplicated or changed', () => {
    const result = resolveExcelPages([row], [{ ...page, name: 'Renamed' }, { ...page, id: 'other' }]);
    expect(result.rows[0]).toMatchObject({ pageId: page.id, pageName: 'Renamed' });
    expect(result.pagePermissionIssues).toEqual([]);
  });
  it.each(['', '61590553877833'])('resolves a missing or unlisted ID %s by exact name for every account', id => {
    const result = resolveExcelPages([{ ...row, pageId: id }, { ...row, rowId: 'r2', accountId: 'act_2', pageId: id }], [page]);
    expect(result.rows.map(item => item.pageId)).toEqual([page.id, page.id]);
    expect(result.pagePermissionIssues).toEqual([]);
  });
  it('does not fall back to another Page when the ID exists but lacks ADVERTISE', () => {
    const result = resolveExcelPages([row], [{ ...page, tasks: ['ANALYZE'] }, { ...page, id: 'other' }]);
    expect(result.rows[0]?.pageId).toBe(page.id);
    expect(result.pagePermissionIssues[0]?.message).toContain('ADVERTISE');
  });
  it('checks ADVERTISE on a name match', () => {
    const result = resolveExcelPages([{ ...row, pageId: '' }], [{ ...page, tasks: [] }]);
    expect(result.pagePermissionIssues[0]?.message).toContain('ADVERTISE');
  });
  it('rejects ambiguous names even when only one namesake can advertise', () => {
    const result = resolveExcelPages([{ ...row, pageId: 'unknown' }], [page, { ...page, id: 'other', tasks: [] }]);
    expect(result.rows[0]?.pageId).toBe('');
    expect(result.pagePermissionIssues[0]?.message).toContain('多个');
  });
  it('does not use partial or case-insensitive names and clears unresolved IDs', () => {
    const result = resolveExcelPages([row], [{ ...page, id: 'other', name: 'yjjpjyh-07' }]);
    expect(result.rows[0]?.pageId).toBe('');
    expect(result.pagePermissionIssues[0]?.message).toContain('未找到');
    expect(row.pageId).toBe(page.id);
  });
});
