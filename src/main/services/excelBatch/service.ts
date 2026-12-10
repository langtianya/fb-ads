import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ExcelBatchPreview, ExcelBatchReport, ExcelBatchRequest, ExcelWritebackResult } from '../../../shared/excelBatch.js';
import type { AutomationConfig, ExecutionLogEntry, PlannedTask, TaskResult } from '../../../shared/types.js';
import { createTaskPreview } from '../../domain/taskPlanner.js';
import type { MetaApiRuntime } from '../metaApiRuntime.js';
import { MetaApiError } from '../metaApi/metaApiErrors.js';
import { fingerprint, importWorkbook, writeWorkbookResults, type ImportedWorkbook, type WorkbookResult } from './workbook.js';
import type { AuthorizationProfiles } from '../authorizationProfiles.js';
import { configForCreateAdAccount } from '../../../shared/createAdAccounts.js';

interface Plan {
  id: string;
  imported: ImportedWorkbook;
  items: Array<{ rowId: string; task: PlannedTask; config: AutomationConfig }>;
  simulation: boolean;
  consumed: boolean;
}
interface Journal {
  batchId: string;
  imported: ImportedWorkbook;
  simulation: boolean;
  entries: WorkbookResult[];
  running?: { rowId: string; taskId: string; accountId: string; stage: string; objects: WorkbookResult['objects'] };
}

export class ExcelBatchService {
  private imports = new Map<string, ImportedWorkbook>();
  private plans = new Map<string, Plan>();
  constructor(private readonly journalDir: string) {}

  accountRows(importId: string) {
    const imported = this.imports.get(importId);
    if (!imported) throw new Error('请重新导入 Excel');
    return imported.session.rows;
  }

  async accountRuntime(config: AutomationConfig, accountId: string, profiles: AuthorizationProfiles) {
    const rows = this.accountRows(config.excelImportId).filter(row => row.accountId.replace(/^act_/, '') === accountId.replace(/^act_/, ''));
    if (rows.length !== 1) throw new Error(`账户 ${accountId} 在 Excel 中不存在或重复`);
    const row = rows[0]!;
    if (row.issue) throw new Error(row.issue);
    const accountConfig = configForCreateAdAccount(config, row.accountId);
    return profiles.forUser({ ...accountConfig, accountId: row.accountId, targetAccountIds: [row.accountId],
      excelOperatorId: row.operatorId ?? '', createAdApi: { ...accountConfig.createAdApi, targetAccountId: row.accountId } }, row.userName);
  }

  assertScope(config: AutomationConfig, accountIds: string[]): void {
    const imported = this.imports.get(config.excelImportId);
    if (imported?.session.rows.some(row => !row.userName.trim())) throw new Error('Excel 没有用户名称');
    const operator = imported?.session.operators.find(o => o.id === config.excelOperatorId);
    if (!operator || operator.authorizationProfileId !== config.authorizationProfileId || operator.issue) {
      throw new Error(operator?.issue || '请导入 Excel 并选择当前操作号');
    }
    for (const id of accountIds.filter(Boolean)) {
      const row = imported!.session.rows.find(r => r.operatorId === operator.id && r.accountId.replace(/^act_/, '') === id.replace(/^act_/, ''));
      if (!row || row.issue) throw new Error(row?.issue || `账户 ${id} 不属于当前操作号`);
    }
  }

  allowedAccounts(config: AutomationConfig): Set<string> {
    this.assertScope(config, []);
    return new Set(this.imports.get(config.excelImportId)!.session.rows
      .filter(r => r.operatorId === config.excelOperatorId && !r.issue).map(r => r.accountId.replace(/^act_/, '')));
  }

  /** Write ordinary cockpit execution results to the most recently imported workbook. */
  async writebackCurrentExecution(results: TaskResult[], config: AutomationConfig): Promise<ExcelWritebackResult | null> {
    if (!results.length || !this.imports.size) return null;
    const imported = this.imports.get(config.excelImportId)!;
    if (!imported) throw new Error('本次执行对应的 Excel 导入记录不存在');
    const rowsByAccount = new Map(imported.session.rows.map(row => [row.accountId, row]));
    for (const result of results) {
      const matches = imported.session.rows.filter(row => row.accountId === result.accountId);
      if (matches.length !== 1 || matches[0]!.issue) throw new Error('回写账户不存在、重复或已被阻止');
    }
    const entries: WorkbookResult[] = results.flatMap(result => {
      const row = rowsByAccount.get(result.accountId);
      if (!row) return [];
      return [{ rowId: row.rowId, result, objects: result.newObjectId ? [{ type: 'campaign', id: result.newObjectId }] : [] }];
    });
    if (!entries.length) return null;
    const batchId = randomUUID();
    const filePath = await writeWorkbookResults(imported, batchId, entries, false);
    return { filePath, error: '' };
  }

  async import(filePath: string) {
    const imported = await importWorkbook(filePath);
    await mkdir(this.journalDir, { recursive: true });
    for (const name of await readdir(this.journalDir)) {
      if (!name.endsWith('.json')) continue;
      const previous = JSON.parse(await readFile(join(this.journalDir, name), 'utf8')) as Journal;
      if (previous.simulation || previous.imported.filePath !== filePath) continue;
      const attempted = new Set([
        ...previous.entries.filter(e => e.result.status !== 'skipped').map(e => e.result.accountId),
        ...(previous.running ? [previous.running.accountId] : [])
      ]);
      for (const row of imported.session.rows) if (attempted.has(row.accountId)) row.issue = `已有执行记录，先核验批次 ${previous.batchId}`;
    }
    imported.snapshotPath = join(this.journalDir, `${imported.session.importId}.xlsx`);
    await copyFile(filePath, imported.snapshotPath);
    this.imports.set(imported.session.importId, imported);
    return imported.session;
  }

  async preview(request: ExcelBatchRequest, runtime: MetaApiRuntime): Promise<ExcelBatchPreview> {
    const imported = this.imports.get(request.importId);
    if (!imported) throw new Error('请重新导入 Excel');
    if (!Array.isArray(request.selections) || !request.selections.length) throw new Error('请选择并保存至少一个账户配置');
    const plan: Plan = { id: randomUUID(), imported, items: [], simulation: request.simulation === true, consumed: false };
    const errors: ExcelBatchPreview['validationErrors'] = [];
    const seen = new Set<string>();
    for (const selection of request.selections) {
      const row = imported.session.rows.find(r => r.rowId === selection.rowId);
      if (!row || row.issue || seen.has(row.accountId)) throw new Error(row?.issue || '账户记录无效或重复');
      seen.add(row.accountId);
      const config = structuredClone(selection.config);
      if (config.operationMode !== 'create-ad' || config.createAdApi.targetAccountId.replace(/^act_/, '') !== row.accountId.replace(/^act_/, '')) throw new Error('Excel 账户与已保存配置不一致');
      config.createAdApi.targetAccountId = row.accountId;
      config.accountId = row.accountId;
      config.targetAccountIds = [row.accountId];
      config.executionMode = plan.simulation ? 'simulation' : 'live';
      const preview = createTaskPreview(config);
      errors.push(...preview.validationErrors.map(e => ({ ...e, message: `${row.accountId}：${e.message}` })));
      for (const task of preview.tasks) {
        task.index = plan.items.length + 1;
        task.id = `${plan.id}-${task.index}`;
        plan.items.push({ rowId: row.rowId, task, config });
      }
    }
    if (!errors.length) this.plans.set(plan.id, plan);
    const tasks = errors.length ? [] : plan.items.map(i => i.task);
    return { planId: errors.length ? '' : plan.id, tasks, validationErrors: errors,
      summary: { total: tasks.length, batchCount: new Set(tasks.map(t => t.scheduledStartTime)).size,
        firstStartTime: tasks[0]?.scheduledStartTime ?? '', lastStartTime: tasks.at(-1)?.scheduledStartTime ?? '' } };
  }

  async execute(planId: string, runtime: MetaApiRuntime, shouldStop: () => boolean, onLog?: (log: ExecutionLogEntry) => void, resolveConfig?: (config: AutomationConfig) => Promise<AutomationConfig>): Promise<ExcelBatchReport> {
    const plan = this.plans.get(planId);
    if (!plan || plan.consumed) throw new Error('预览不存在或已经执行，请勿重复提交');
    if (!plan.simulation && fingerprint(await readFile(plan.imported.filePath)) !== plan.imported.fingerprint) throw new Error('源 Excel 已被外部修改，请重新导入并预览');
    if (plan.items.some(item => plan.imported.session.rows.find(row => row.rowId === item.rowId)?.issue)) throw new Error('所选账户已有执行记录，请重新导入并核验');
    if (resolveConfig) for (const item of plan.items) item.config = await resolveConfig(item.config);
    plan.consumed = true;
    const journal: Journal = { batchId: plan.id, imported: plan.imported, simulation: plan.simulation, entries: [] };
    await this.save(journal);
    let halted = false;
    let writebackError = '';
    const logs: ExecutionLogEntry[] = [];
    const log = (message: string) => {
      const entry: ExecutionLogEntry = { id: randomUUID(), timestamp: new Date().toISOString(), level: 'info', message };
      logs.push(entry); onLog?.(entry);
    };
    for (const { task, config, rowId } of plan.items) {
      const startedAt = new Date().toISOString();
      const objects: WorkbookResult['objects'] = [];
      const result: TaskResult = { taskId: task.id, index: task.index, accountId: task.accountId, status: 'skipped', sourceName: task.sourceName,
        sourceId: '', newObjectId: '', completedSteps: '', failedStep: '', errorMessage: '', suggestedAction: '', manualReview: false, startedAt, finishedAt: '' };
      if (halted || shouldStop()) result.errorMessage = '已安全停止，未开始';
      else {
        log(`Excel 批次 ${plan.id}：账户 ${formatAccountLabel(task)} 开始${plan.simulation ? '模拟' : '创建'}`);
        if (!plan.simulation) plan.imported.session.rows.find(row => row.rowId === rowId)!.issue = '账户已提交执行，请核验结果，不重复创建';
        journal.running = { rowId, taskId: task.id, accountId: task.accountId, stage: 'preflight', objects };
        await this.save(journal);
        try {
          if (!plan.simulation) {
            const created = await runtime.createAd.execute(task, config, {
              onStageProgress: progress => { if (journal.running) journal.running.stage = progress.stage; log(`${task.accountId}：${progress.stage} ${progress.status}`); },
              onObjectCreated: async object => { objects.push(object); await this.save(journal); }
            });
            result.newObjectId = created.id;
            result.manualReview = Boolean(config.enableAdvancedCreativeEnhancements || config.enableRequiredCreativeEnhancements || created.enhancementVerification?.unconfirmed.length || created.enhancementVerification?.error);
          }
          result.status = 'success';
        } catch (error) {
          result.status = 'failed';
          result.failedStep = journal.running?.stage ?? '';
          result.errorMessage = error instanceof Error ? error.message : String(error);
          result.newObjectId = objects.find(o => o.type === 'campaign')?.id ?? '';
          result.manualReview = true;
          result.suggestedAction = '核验已创建对象和 Meta 实际结果，不自动重试创建';
          // An uncertain write or a partial failure must not become another POST attempt.
          halted = true;
          if (error instanceof MetaApiError && [4, 17, 32, 613].includes(error.code)) halted = true;
        }
      }
      result.completedSteps = objects.map(o => o.type).join('、');
      result.finishedAt = new Date().toISOString();
      journal.entries.push({ rowId, result, objects });
      log(`${task.accountId}：${result.status}${result.errorMessage ? `；${result.errorMessage}` : ''}`);
      delete journal.running;
      await this.save(journal);
      try {
        await writeWorkbookResults(plan.imported, plan.id, journal.entries, plan.simulation);
        writebackError = '';
        await this.save(journal);
      } catch (error) {
        writebackError = error instanceof Error ? error.message : String(error);
        halted = true;
      }
    }
    const results = journal.entries.map(e => e.result);
    return { batchId: plan.id, simulation: plan.simulation, writebackError, logs, results,
      summary: { total: results.length, success: results.filter(r => r.status === 'success').length,
        failed: results.filter(r => r.status === 'failed').length, skipped: results.filter(r => r.status === 'skipped').length,
        partialSuccess: results.filter(r => r.status === 'failed' && r.newObjectId).length, manualReview: results.filter(r => r.manualReview).length } };
  }

  private async save(journal: Journal) {
    await mkdir(this.journalDir, { recursive: true });
    const path = join(this.journalDir, `${journal.batchId}.json`);
    await writeFile(`${path}.tmp`, JSON.stringify(journal, null, 2), 'utf8');
    await rename(`${path}.tmp`, path);
  }

  async retryWriteback(batchId: string, outputPath?: string) {
    if (!/^[\da-f-]{36}$/.test(batchId)) throw new Error('批次 ID 无效');
    const journal = JSON.parse(await readFile(join(this.journalDir, `${batchId}.json`), 'utf8')) as Journal;
    if (journal.running) {
      const running = journal.running;
      journal.entries.push({ rowId: running.rowId, objects: running.objects, result: {
        taskId: running.taskId, index: journal.entries.length + 1, accountId: running.accountId, status: 'failed', sourceName: '', sourceId: '',
        newObjectId: running.objects.find(o => o.type === 'campaign')?.id ?? '', completedSteps: running.objects.map(o => o.type).join('、'),
        failedStep: running.stage, errorMessage: '程序中断，创建结果待核验；不得直接重跑', suggestedAction: '核对 Meta 实际对象', manualReview: true,
        startedAt: '', finishedAt: new Date().toISOString()
      } });
      delete journal.running;
      await this.save(journal);
    }
    const filePath = await writeWorkbookResults(journal.imported, batchId, journal.entries, journal.simulation, outputPath);
    await this.save(journal);
    return { filePath, error: '' };
  }
}

function formatAccountLabel(task: PlannedTask): string {
  const name = task.accountName?.trim() ?? '';
  return name && name !== task.accountId ? `${name} / ${task.accountId}` : task.accountId;
}
