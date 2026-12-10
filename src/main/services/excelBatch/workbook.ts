import { createHash, randomUUID } from 'node:crypto';
import { copyFile, open, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { read, write, utils, type WorkBook } from 'xlsx';
import type { ExcelImportSession } from '../../../shared/excelBatch.js';
import type { TaskResult } from '../../../shared/types.js';

export interface ImportedWorkbook {
  session: ExcelImportSession;
  filePath: string;
  fingerprint: string;
  backupPath?: string;
  snapshotPath?: string;
}
export const fingerprint = (data: Buffer): string => createHash('sha256').update(data).digest('hex');

export function parseWorkbook(book: WorkBook, fileName: string): ExcelImportSession {
  const session: ExcelImportSession = { importId: randomUUID(), fileName, rows: [], operators: [], issues: [] };
  for (const sheetName of book.SheetNames) {
    const sheet = book.Sheets[sheetName];
    if (!sheet) continue;
    const rows = utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true });
    const headerRow = rows.findIndex(row => row.some(value => String(value).trim() === '账户id'));
    if (headerRow < 0) continue;
    const headers = rows[headerRow]!.map(value => String(value).trim());
    if (headers.filter(value => value === '账户id').length !== 1) {
      session.issues.push(`${sheetName}：账户id 表头重复`);
      continue;
    }
    const column = headers.indexOf('账户id');
    const nameColumn = headers.indexOf('账户名称');
    const statusColumn = headers.indexOf('广告创建状态');
    const accountStatusColumn = headers.indexOf('状态');
    const userColumn = headers.indexOf('用户名称');
    const remarkColumn = headers.indexOf('备注');
    const bmColumn = headers.indexOf('bm_id');
    const environmentColumn = headers.indexOf('环境名称');
    const serialColumn = headers.indexOf('serial_number');
    let operator: ExcelImportSession['operators'][number] | undefined;
    let userName = '';
    let pageId = '';
    let pageName = '';
    for (let r = headerRow + 1; r < rows.length; r++) {
      const values = rows[r]!;
      const explicitUser = String(values[userColumn] ?? '').trim();
      const remark = String(values[remarkColumn] ?? '').trim();
      const raw = values[column];
      const isAccountRow = raw !== '' && raw !== undefined && raw !== null;
      const bmId = String(values[bmColumn] ?? '').trim();
      const beginsNextRpaRecord = Boolean(bmId) || [environmentColumn, serialColumn].some(index => index >= 0 && String(values[index] ?? '').trim());
      if (bmId) {
        const bmCell = sheet[utils.encode_cell({ r, c: bmColumn })];
        operator = { id: randomUUID(), bmId, displayName: explicitUser || bmId,
          sheetName, rowNumber: r + 1, authorizationProfileId: '',
          issue: bmCell?.f || (typeof values[bmColumn] === 'number' && bmId.length > 15)
            ? 'BM ID 可能丢失精度，请使用准确文本' : '' };
        session.operators.push(operator);
        userName = explicitUser;
        pageId = ''; pageName = '';
      }
      if (explicitUser && isAccountRow) userName = explicitUser;
      const parsedPage = parsePageFromRemark(remark);
      if (parsedPage && (beginsNextRpaRecord || isAccountRow)) {
        pageId = parsedPage.id;
        pageName = parsedPage.name;
      } else if (beginsNextRpaRecord) {
        pageId = '';
        pageName = '';
      }
      if (!isAccountRow) continue;
      const cell = sheet[utils.encode_cell({ r, c: column })];
      const id = String(raw).trim().replace(/^act_/, '');
      let issue = '';
      if (cell?.f) issue = '账户 ID 不能使用公式';
      else if (typeof raw === 'number' && (!Number.isSafeInteger(raw) || id.length > 15)) issue = '数值账户 ID 可能已丢失精度，请改为准确文本';
      else if (!/^\d+$/.test(id)) issue = '账户 ID 格式无效';
      else if (statusColumn >= 0 && String(values[statusColumn] ?? '').trim() && !String(values[statusColumn]).startsWith('模拟')) issue = '已有广告执行记录，请先核验，避免重复创建';
      if (!operator && session.operators.length > 0) issue = [issue, '账户缺少操作号归属（前面没有 bm_id）'].filter(Boolean).join('；');
      session.rows.push({ rowId: randomUUID(), operatorId: operator?.id ?? '', sheetName, rowNumber: r + 1, accountId: `act_${id}`,
        accountName: nameColumn < 0 ? '' : String(values[nameColumn] ?? ''), userName, pageId, pageName,
        status: String(values[accountStatusColumn] ?? '').trim(), remark, issue });
    }
  }
  for (const [kind, records, key] of [
    ['BM', session.operators, 'bmId'], ['账户', session.rows, 'accountId']
  ] as const) {
    const groups = new Map<string, Array<(typeof records)[number]>>();
    for (const record of records) {
      const id = String((record as unknown as Record<string, unknown>)[key]);
      groups.set(id, [...(groups.get(id) ?? []), record]);
    }
    for (const [id, duplicates] of groups) {
      if (duplicates.length < 2) continue;
      const sets = new Set(duplicates.map(record => 'operatorId' in record ? record.operatorId ?? '' : (record as ExcelImportSession['operators'][number]).id));
      const message = `重复${kind} ${id}，涉及 ${sets.size} 套：${duplicates.map(record => `${record.sheetName} 第 ${record.rowNumber} 行`).join('、')}`;
      session.issues.push(message);
      for (const record of duplicates) record.issue = [record.issue, message].filter(Boolean).join('；');
    }
  }
  for (const row of session.rows) {
    const issue = session.operators.find(operator => operator.id === row.operatorId)?.issue;
    if (issue) row.issue = [row.issue, issue].filter(Boolean).join('；');
  }
  if (!session.rows.length) session.issues.push('没有找到填写了账户id的记录');
  return session;
}

function parsePageFromRemark(value: string): { id: string; name: string } | null {
  if (!value) return null;
  const id = /Graph\s+Page\s+ID\s*[:：]\s*(\d+)/i.exec(value)?.[1] ?? '';
  const name = /主页\s*[:：]\s*([^；;\r\n]+)/.exec(value)?.[1]?.trim() ?? '';
  return id || name ? { id, name } : null;
}

export async function importWorkbook(filePath: string): Promise<ImportedWorkbook> {
  await assertWorkbookAvailable(filePath);
  const bytes = await readFile(filePath);
  // Keep the selected absolute path in the session so the UI identifies the
  // exact workbook being operated on, even when several files share a name.
  const session = parseWorkbook(read(bytes, { type: 'buffer', cellStyles: true }), resolve(filePath));
  return { session, filePath, fingerprint: fingerprint(bytes) };
}

export interface WorkbookResult { rowId: string; result: TaskResult; objects: Array<{ type: string; id: string }> }
export async function writeWorkbookResults(
  imported: ImportedWorkbook, batchId: string, entries: WorkbookResult[], simulation: boolean, outputPath?: string
): Promise<string> {
  if (outputPath && resolve(outputPath).toLowerCase() === resolve(imported.filePath).toLowerCase()) throw new Error('另存结果请选择不同文件，原文件请使用重试回写');
  const targetPath = outputPath ?? imported.filePath;
  if (!outputPath) await assertWorkbookAvailable(imported.filePath);
  const bytes = await readFile(outputPath && imported.snapshotPath ? imported.snapshotPath : imported.filePath);
  if (!outputPath && fingerprint(bytes) !== imported.fingerprint) throw new Error('源 Excel 已被外部修改，请核对后从执行记录另存结果，不能覆盖');
  const book = read(bytes, { type: 'buffer', cellStyles: true });
  for (const entry of entries) {
    const row = imported.session.rows.find(item => item.rowId === entry.rowId);
    if (!row) throw new Error('回写记录不存在');
    const sheet = book.Sheets[row.sheetName];
    if (!sheet) throw new Error('源工作表不存在');
    const data = utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    const headerRow = data.findIndex(values => values.some(v => String(v).trim() === '账户id'));
    if (headerRow < 0) throw new Error('账户表头不存在');
    const headers = data[headerRow]!.map(v => String(v).trim());
    const id = String(data[row.rowNumber - 1]?.[headers.indexOf('账户id')] ?? '').trim().replace(/^act_/, '');
    if (`act_${id}` !== row.accountId) throw new Error('源行账户已变化，停止回写');
    const success = entry.result.status === 'success';
    const remark = buildExecutionRemark(entry, simulation);
    // Keep the RPA-compatible contract in the original three columns only.
    // API diagnostics are kept in the execution journal, not written into the
    // user's account table.
    const rpaStatus = success ? '完成' : '未完成';
    const excelTime = formatExcelDateTime(entry.result.finishedAt);
    const values: Record<string, string> = {
      状态: simulation ? '未完成' : rpaStatus,
      备注: remark,
      时间: excelTime
    };
    for (const [key, value] of Object.entries(values)) {
      let c = headers.indexOf(key);
      if (c < 0) { c = Math.max(headers.length, utils.decode_range(sheet['!ref'] ?? 'A1').e.c + 1); headers[c] = key; utils.sheet_add_aoa(sheet, [[key]], { origin: { r: headerRow, c } }); }
      utils.sheet_add_aoa(sheet, [[value]], { origin: { r: row.rowNumber - 1, c } });
    }
  }
  const output = write(book, { type: 'buffer', bookType: 'xlsx', cellStyles: true }) as Buffer;
  const target = targetPath;
  if (!outputPath && !imported.backupPath) {
    imported.backupPath = `${imported.filePath}.${batchId}.bak`;
    await copyFile(imported.filePath, imported.backupPath);
  }
  const temp = `${target}.${randomUUID()}.tmp`;
  await writeFile(temp, output);
  if (!outputPath && fingerprint(await readFile(imported.filePath)) !== imported.fingerprint) throw new Error('保存期间源 Excel 已变化，已停止覆盖');
  try {
    await rename(temp, target);
  } catch (error) {
    await writeFile(temp, output).catch(() => undefined);
    throw new Error(`Excel 文件可能正在被其他软件打开，请关闭后重试：${error instanceof Error ? error.message : String(error)}`);
  }
  if (!outputPath) imported.fingerprint = fingerprint(output);
  return target;
}

function formatExcelDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  }).formatToParts(date);
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

/** Best-effort Windows lock check. It catches the sharing violations exposed
 * by Excel/other editors without modifying the workbook. */
async function assertWorkbookAvailable(filePath: string): Promise<void> {
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    handle = await open(filePath, 'r+');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EACCES' || code === 'EBUSY' || code === 'EPERM') {
      throw new Error('Excel 文件正在被其他软件打开，请关闭文件后重试');
    }
    throw error;
  } finally {
    await handle?.close().catch(() => undefined);
  }
}

/**
 * Excel remark format: identify the execution channel first, then append the
 * platform error or post-publish status when one is available. This keeps
 * creation success separate from delivery state (for example, spend caps).
 */
function buildExecutionRemark(entry: WorkbookResult, simulation: boolean): string {
  const prefix = `${simulation ? '模拟：' : ''}API创建`;
  const error = entry.result.errorMessage.trim();
  if (error) return `${prefix}；错误：${error}`;
  const deliveryStatus = entry.result.deliveryStatus?.trim();
  if (deliveryStatus) return `${prefix}；投放状态：${deliveryStatus}`;
  if (entry.result.status === 'success') return prefix;
  return `${prefix}；状态：${entry.result.status === 'skipped' ? '未开始' : '待核验'}`;
}
