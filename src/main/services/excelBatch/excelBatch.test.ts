import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { read, utils, write } from 'xlsx';
import { scenario } from '../../../../tests/createAdFixtures.js';
import { ExcelBatchService } from './service.js';
import { parseWorkbook } from './workbook.js';
import { excelAutoSelectAccountIds } from '../../../shared/excelBatch.js';
import type { MetaApiRuntime } from '../metaApiRuntime.js';
import { AuthorizationProfiles } from '../authorizationProfiles.js';

const dirs: string[] = [];
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });
async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'excel-batch-')); dirs.push(dir);
  const book = utils.book_new();
  utils.book_append_sheet(book, utils.aoa_to_sheet([
    ['serial_number', '环境名称', 'bm_id', '账户id', '账户名称', '状态'],
    ['rpa-1', 'browser', '2004915376891982', '', '', '完成'],
    ['', '', '', '1105226628640539', 'one', ''],
    ['', '', '', '1830981554735676', 'two', '']
  ]), 'Sheet1');
  book.Sheets.Sheet1!['!cols'] = [{ wch: 25 }];
  const file = join(dir, 'input.xlsx');
  await writeFile(file, write(book, { type: 'buffer', bookType: 'xlsx' }));
  const service = new ExcelBatchService(join(dir, 'journals'));
  const session = await service.import(file);
  const selections = session.rows.map(row => {
    const config = scenario().config;
    config.createAdObjective = 'engagement';
    config.createAdConversionLocation = 'instagram-or-facebook';
    config.createAdApi.targetAccountId = row.accountId;
    return { rowId: row.rowId, config };
  });
  const execute = vi.fn();
  const runtime = { createAd: { execute }, assets: {} } as unknown as MetaApiRuntime;
  return { dir, file, service, session, selections, execute, runtime };
}
describe('Excel batch workflow', () => {
  it('routes two users accounts to their own saved tokens and writes each result to its source row', async () => {
    const f = await fixture();
    const profiles = new AuthorizationProfiles(f.dir);
    for (const [index, name] of ['Mike', 'Ann'].entries()) {
      const view = await profiles.add('', '');
      await profiles.save(view.selectedId, { accessToken: `${name}-token`, accessTokenExpiresAt: '2099-01-01T00:00:00Z', facebookUserId: `${name}-id`, facebookUserName: name }, 'facebook-server');
      f.session.rows[index]!.userName = name;
    }
    for (const selection of f.selections) selection.config.excelImportId = f.session.importId;
    const resolve = (config: typeof f.selections[number]['config']) => f.service.accountRuntime(config, config.createAdApi.targetAccountId, profiles);
    const plan = await f.service.preview({ importId: f.session.importId, selections: f.selections, simulation: false }, f.runtime);
    f.execute.mockImplementation(async (_task, config) => ({ id: `campaign-${config.facebookUserName}` }));
    const report = await f.service.execute(plan.planId, f.runtime, () => false, undefined, resolve);
    expect(f.execute.mock.calls.map(call => call[1].accessToken)).toEqual(['Mike-token', 'Ann-token']);
    expect(report.results.map(result => result.newObjectId)).toEqual(['campaign-Mike', 'campaign-Ann']);
    const output = read(await readFile(f.file), { type: 'buffer' });
    const rows = utils.sheet_to_json<Record<string, string>>(output.Sheets.Sheet1!);
    expect(rows[1]?.['状态']).toBe('完成');
    expect(rows[2]?.['状态']).toBe('完成');
  });
  it('prefers Graph Page ID and retains name-only remarks without inheriting the previous ID', () => {
    const book = utils.book_new();
    utils.book_append_sheet(book, utils.aoa_to_sheet([
      ['账户id', '环境名称', '备注'],
      ['', 'RPA1', '接收授权：完成；主页：Yjjpjyh-07；主页ID：61590553877833；Graph Page ID：1246362715217656'],
      ['101', '', ''],
      ['102', '', ''],
      ['', 'RPA2', '主页：Name only'],
      ['103', '', ''],
      ['', 'RPA3', 'graph page id: 1246362715217657;主页：English punctuation'],
      ['104', '', ''],
      ['', 'RPA4', '主页ID：61590553877833'],
      ['105', '', '']
    ]), 'Data');
    expect(parseWorkbook(book, 'pages.xlsx').rows.map(({ pageId, pageName }) => ({ pageId, pageName }))).toEqual([
      { pageId: '1246362715217656', pageName: 'Yjjpjyh-07' },
      { pageId: '1246362715217656', pageName: 'Yjjpjyh-07' },
      { pageId: '', pageName: 'Name only' },
      { pageId: '1246362715217657', pageName: 'English punctuation' },
      { pageId: '', pageName: '' }
    ]);
  });
  it('only auto-selects blank account rows, without inheriting RPA status or remarks', () => {
    const book = utils.book_new();
    utils.book_append_sheet(book, utils.aoa_to_sheet([
      ['账户id', '环境名称', '状态', '备注'],
      ['', 'RPA', '完成', '主页：Page；主页ID：12345'],
      ['101', '', '', ''],
      ['102', '', '完成', ''],
      ['103', '', '', '已经操作'],
      ['104', '', '完成', '已经操作'],
      ['105', '', '  ', '\t'],
      ['106', '', 0, '']
    ]), 'Data');
    const { rows } = parseWorkbook(book, 'accounts.xlsx');
    expect(rows).toHaveLength(6);
    expect(rows.every(row => !row.issue)).toBe(true);
    expect(rows[0]).toMatchObject({ status: '', remark: '', pageId: '', pageName: 'Page' });
    expect(excelAutoSelectAccountIds(rows)).toEqual(['act_101', 'act_105']);
    expect(excelAutoSelectAccountIds(rows.filter(row => row.status || row.remark))).toEqual([]);
  });
  it('reads account rows independently of RPA fields, associates the preceding Excel user, and detects precision loss and duplicates', () => {
    const book = utils.book_new();
    utils.book_append_sheet(book, utils.aoa_to_sheet([
      ['账户id', '环境名称', 'bm_id', '用户名称', '备注'],
      ['', 'RPA only', 'bm-1', 'Lindsey Gray', '接收授权：完成；主页：Yjjpjyh-07；主页ID：61590553877833'],
      ['1105226628640539', '', '', ''],
      ['1105226628640539', 'other', '', ''],
      [1105226628640539, '', '', ''],
      ['', 'new RPA record', 'bm-2', ''],
      ['1830981554735676', '', '', '']
    ]), 'Data');
    const result = parseWorkbook(book, 'test.xlsx');
    expect(result.rows).toHaveLength(4);
    expect(result.rows[0]).toMatchObject({ accountId: 'act_1105226628640539', rowNumber: 3, userName: 'Lindsey Gray', pageName: 'Yjjpjyh-07', pageId: '' });
    expect(result.rows[0]?.issue).toContain('重复');
    expect(result.rows[1]?.issue).toContain('重复');
    expect(result.rows[2]?.issue).toContain('精度');
    expect(result.rows[3]).toMatchObject({ accountId: 'act_1830981554735676', userName: '', pageId: '', pageName: '' });
  });
  it('simulates without API calls, preserves RPA data and retries writeback without duplicate details', async () => {
    const f = await fixture();
    const preview = await f.service.preview({ importId: f.session.importId, selections: f.selections, simulation: true }, f.runtime);
    expect(preview.validationErrors).toEqual([]);
    expect(new Set(preview.tasks.map(t => t.id)).size).toBe(2);
    const report = await f.service.execute(preview.planId, f.runtime, () => false);
    expect(report.summary.success).toBe(2);
    expect(report.writebackError).toBe('');
    expect(f.execute).not.toHaveBeenCalled();
    await f.service.retryWriteback(report.batchId);
    const book = read(await readFile(f.file), { type: 'buffer', cellStyles: true });
    expect(book.Sheets.Sheet1?.B2?.v).toBe('browser');
    expect(book.Sheets.Sheet1?.F2?.v).toBe('完成');
    expect(book.Sheets.Sheet1?.D3?.v).toBe('1105226628640539');
    expect(book.Sheets.Sheet1?.D3?.t).toBe('s');
    expect(book.Sheets.Sheet1?.['!cols']?.[0]?.wch).toBeGreaterThan(20);
    expect(book.SheetNames).not.toContain('广告执行明细');
    await expect(f.service.execute(preview.planId, f.runtime, () => false)).rejects.toThrow('已经执行');
    expect((await readFile(join(f.dir, 'journals', `${report.batchId}.json`), 'utf8'))).not.toContain('test-token');
  });
  it('persists partial IDs, stops subsequent accounts and recovers after restart without another POST', async () => {
    const f = await fixture();
    f.execute.mockImplementation(async (_task, _config, options) => {
      await options.onObjectCreated({ type: 'campaign', id: 'created-1' });
      throw new Error('connection interrupted');
    });
    const preview = await f.service.preview({ importId: f.session.importId, selections: f.selections, simulation: false }, f.runtime);
    const report = await f.service.execute(preview.planId, f.runtime, () => false);
    expect(report.summary).toMatchObject({ failed: 1, skipped: 1, partialSuccess: 1 });
    expect(f.execute).toHaveBeenCalledTimes(1);
    expect(report.results[0]?.newObjectId).toBe('created-1');
    const restarted = new ExcelBatchService(join(f.dir, 'journals'));
    await restarted.retryWriteback(report.batchId);
    expect(f.execute).toHaveBeenCalledTimes(1);
  });
  it('refuses external modifications and can save a result copy from its snapshot', async () => {
    const f = await fixture();
    const preview = await f.service.preview({ importId: f.session.importId, selections: f.selections, simulation: true }, f.runtime);
    await writeFile(f.file, 'external change');
    const report = await f.service.execute(preview.planId, f.runtime, () => false);
    expect(report.writebackError).toContain('外部修改');
    expect(report.summary.skipped).toBe(1);
    const target = join(f.dir, 'recovered.xlsx');
    await f.service.retryWriteback(report.batchId, target);
    expect(read(await readFile(target), { type: 'buffer' }).SheetNames).not.toContain('广告执行明细');
    expect(await readFile(f.file, 'utf8')).toBe('external change');
  });
});
