import type {
  AutomationConfig,
  ExecutionLogEntry,
  ExecutionReport,
  PlannedTask,
  TaskResult,
  ValidationError
} from '../../shared/types.js';
import { formatSourceTypeLabel } from '../../shared/displayLabels.js';
import { shouldCreateAutomaticRule } from '../../shared/ruleTemplateState.js';
import { createMetaAwareTaskPreview } from './previewService.js';
import {
  MetaApiError,
  mapMetaApiError
} from './metaApi/metaApiErrors.js';
import type {
  MetaLayeredCopyResponse,
  MetaUpdateResponse
} from './metaApi/metaApiDomainTypes.js';
import type { MetaCopyPreparation } from './metaApi/copy/standard/metaNonOriginalPostCreative.js';
import type {
  CreateAdApiExecutionOptions,
  CreateAdApiResult,
  CreateAdApiStageProgress
} from './metaApi/createAd/api/index.js';
import { isBlockingValidationError } from '../../shared/directCreateAd.js';

export type TaskExecutionClient = {
  copyObject(task: PlannedTask, config: AutomationConfig): Promise<{ id: string }>;
  applyRule(newObjectId: string, task: PlannedTask, config: AutomationConfig): Promise<{ id: string }>;
  prepareCopy?(task: PlannedTask, config: AutomationConfig): Promise<MetaCopyPreparation | undefined>;
  updateCopiedObject(newObjectId: string, task: PlannedTask, config: AutomationConfig): Promise<MetaUpdateResponse | void>;
  executeCreateAdApi?(
    task: PlannedTask,
    config: AutomationConfig,
    options?: CreateAdApiExecutionOptions
  ): Promise<CreateAdApiResult>;
  completeLayeredCopy?(
    newObjectId: string,
    task: PlannedTask,
    config: AutomationConfig,
    options?: import('./metaApi/metaApiDomainTypes.js').MetaLayeredCopyOptions
  ): Promise<MetaLayeredCopyResponse>;
};

export type MetaApiExecutionServices = TaskExecutionClient & Parameters<typeof createMetaAwareTaskPreview>[1];

const STEP_COPY = '复制';
const STEP_PREPARE = '素材预检查';
const STEP_UPDATE = '投放配置';
const STEP_LAYERED_COPY = '广告组/广告';
const STEP_RULE = '自动规则';
const STEP_NOT_STARTED = '未开始';
const STEP_API_BUDGET_PREFLIGHT = '预算预检';
const STEP_API_CAMPAIGN = '创建 Campaign';
const STEP_API_ADSET = '创建 Ad Set';
const STEP_API_CREATIVE = '创建 Creative';
const STEP_API_AD = '创建 Ad';

export type MetaApiExecutionReport = ExecutionReport & {
  validationErrors: ValidationError[];
};

export interface MetaApiExecutionOptions {
  onLog?: (log: ExecutionLogEntry) => void;
  shouldStop?: () => boolean;
}

export async function executeMetaApiTasks(
  config: AutomationConfig,
  client: MetaApiExecutionServices,
  options: MetaApiExecutionOptions = {}
): Promise<MetaApiExecutionReport> {
  const preview = await createMetaAwareTaskPreview(config, client);
  if (preview.validationErrors.some(isBlockingValidationError)) {
    return {
      logs: [],
      results: [],
      summary: {
        total: 0,
        success: 0,
        failed: 0,
        skipped: 0,
        partialSuccess: 0,
        manualReview: 0
      },
      validationErrors: preview.validationErrors
    };
  }

  const report = await executeMetaApiTaskPlan(preview.tasks, config, client, options);
  return {
    ...report,
    validationErrors: []
  };
}

export async function executeMetaApiTaskPlan(
  tasks: PlannedTask[],
  config: AutomationConfig,
  client: TaskExecutionClient,
  options: MetaApiExecutionOptions = {}
): Promise<ExecutionReport> {
  const logs: ExecutionLogEntry[] = [];
  const results: TaskResult[] = [];

  pushLog(logs, 'info', `准备执行 ${tasks.length} 条${config.operationMode === 'create-ad' ? '创建广告' : '复制'}任务`, options);

  let stoppedByRateLimit = false;
  for (const [taskIndex, task] of tasks.entries()) {
    const startedAt = new Date().toISOString();
    if (options.shouldStop?.()) {
      const remainingTasks = tasks.slice(taskIndex);
      pushLog(logs, 'warning', `已安全停止，剩余 ${remainingTasks.length} 条任务未开始`, options);
      for (const remainingTask of remainingTasks) {
        results.push(buildSkippedResult(remainingTask, '用户安全停止，未开始'));
      }
      break;
    }

    if (stoppedByRateLimit) {
      results.push(buildSkippedResult(task, '因 Meta 限流停止执行，未开始'));
      continue;
    }

    let copiedObjectId = '';
    let failedStep = STEP_COPY;
    const completedSteps: string[] = [];
    pushLog(
      logs,
      'info',
      task.operationMode === 'create-ad'
        ? `任务 ${task.index} 开始：直接创建广告，账户 ${formatAccountLabel(task)}`
        : `任务 ${task.index} 开始：复制${formatTaskSource(task)}，账户 ${formatAccountLabel(task)}`,
      options,
      buildTaskLogDetails(task, 'task-start', { copyCount: 1 })
    );
    const isApiCreateAd = task.operationMode === 'create-ad' && task.createAdContext.type === 'api';
    pushLog(
      logs,
      'info',
      isApiCreateAd
        ? `任务 ${task.index} API 创建方式：按当前表单直接创建并使用目标账户素材（不下载或上传素材）`
        : `任务 ${task.index} 复制方式：${formatCopyInteractionMode(task)}`,
      options,
      buildTaskLogDetails(task, isApiCreateAd ? 'create-ad-api-mode' : 'copy-interaction-mode')
    );

    try {
      if (isApiCreateAd) {
        pushLog(logs, 'info', `任务 ${task.index} 按当前表单直接创建广告`, options,
          buildTaskLogDetails(task, 'create-ad-api-material-mode'));
        failedStep = STEP_API_BUDGET_PREFLIGHT;
        const created = await client.executeCreateAdApi?.(task, config, {
          onStageProgress: (progress) => {
            const formatted = formatCreateAdApiStageProgress(progress);
            if (progress.status === 'started') {
              failedStep = formatted.step;
            } else if (!completedSteps.includes(formatted.step)) {
              completedSteps.push(formatted.step);
            }
            pushLog(
              logs,
              formatted.level,
              `任务 ${task.index} ${formatted.message}`,
              options,
              buildTaskLogDetails(task, `create-ad-api-stage-${progress.stage}-${progress.status}`, {
                createAdApiStage: progress
              })
            );
          }
        });
        if (!created) throw new MetaApiError('当前 Meta API Client 不支持 API 创建广告');
        copiedObjectId = created.id;
        if (completedSteps.length === 0) {
          completedSteps.push(
            STEP_API_BUDGET_PREFLIGHT,
            STEP_API_CAMPAIGN,
            STEP_API_ADSET,
            STEP_API_CREATIVE,
            STEP_API_AD
          );
        }
        const finishedAt = new Date().toISOString();
        results.push({
          taskId: task.id, index: task.index, accountId: task.accountId, status: 'success',
          sourceName: task.sourceName, sourceId: task.sourceId, newObjectId: created.id,
          completedSteps: formatCompletedSteps(completedSteps), failedStep: '', errorMessage: '', suggestedAction: '',
          ...(created.deliveryStatus ? { deliveryStatus: created.deliveryStatus } : {}),
          manualReview: Boolean(task.enableRequiredCreativeEnhancements || task.enableAdvancedCreativeEnhancements || created.enhancementVerification?.unconfirmed.length || created.enhancementVerification?.error), startedAt, finishedAt
        });
        const creativeKindLabel = formatCreateAdApiCreativeKind(created.creativeKind);
        if (created.enhancementVerification) {
          const verification = created.enhancementVerification;
          pushLog(logs, verification.unconfirmed.length ? 'warning' : 'info',
            `任务 ${task.index} 创意增强 API 报名回传：一致 ${verification.confirmed.length} 项，未确认 ${verification.unconfirmed.length} 项；后台开关状态尚未核验` +
            (verification.confirmed.length ? `；确认：${verification.confirmed.join('、')}` : '') +
            (verification.unconfirmed.length ? `；未确认：${verification.unconfirmed.join('、')}，请在 Ads Manager 核对` : '') +
            (verification.error ? `；读取失败：${verification.error}` : ''), options,
            buildTaskLogDetails(task, 'create-ad-api-enhancements', { ...verification }));
        }
        for (const note of created.enhancementCoverageNotes ?? []) {
          pushLog(logs, 'warning', `任务 ${task.index} ${note}`, options,
            buildTaskLogDetails(task, 'create-ad-api-enhancement-coverage'));
        }
        pushLog(logs, 'success', `任务 ${task.index} API 直接创建${creativeKindLabel}成功：${created.id}`, options,
          buildTaskLogDetails(task, 'create-ad-api-complete', { createdObjects: created.createdObjects }));
        continue;
      }
      let preparation: MetaCopyPreparation | undefined;
      if (task.copyInteractionMode === 'non-original-post') {
        failedStep = STEP_PREPARE;
        pushLog(
          logs,
          'info',
          `任务 ${task.index} 步骤：非原帖素材预检查（创建新帖子，不继承互动）`,
          options,
          buildTaskLogDetails(task, 'prepare-non-original-post-copy')
        );
        preparation = await client.prepareCopy?.(task, config);
        if (!preparation) {
          throw new MetaApiError('当前 Meta API Client 不支持非原帖素材预检查');
        }
        pushLog(
          logs,
          'success',
          `任务 ${task.index} 非原帖素材预检查通过`,
          options,
          buildTaskLogDetails(task, 'prepare-non-original-post-copy-complete')
        );
      }
      failedStep = STEP_COPY;
      pushLog(
        logs,
        'info',
        `任务 ${task.index} 步骤：复制${formatSourceTypeLabel(task.sourceType)}壳子`,
        options,
        buildTaskLogDetails(task, 'copy-object')
      );
      const response = await client.copyObject(task, config);
      copiedObjectId = response.id;
      completedSteps.push(STEP_COPY);
      pushLog(
        logs,
        'info',
        `任务 ${task.index} 复制完成：${response.id}，开始更新投放配置`,
        options,
        buildTaskLogDetails(task, 'copy-object-complete', { newObjectId: response.id })
      );
      failedStep = STEP_UPDATE;
      pushLog(
        logs,
        'info',
        `任务 ${task.index} 步骤：更新投放配置`,
        options,
        buildTaskLogDetails(task, 'update-copied-object', { newObjectId: response.id })
      );
      const updateResult = await client.updateCopiedObject(response.id, task, config);
      completedSteps.push(STEP_UPDATE);
      pushLog(
        logs,
        'success',
        formatUpdateSuccessLog(task.index, updateResult),
        options,
        buildTaskLogDetails(task, 'update-copied-object-complete', { newObjectId: response.id })
      );

      failedStep = STEP_LAYERED_COPY;
      pushLog(
        logs,
        'info',
        `任务 ${task.index} 步骤：补齐广告组和广告`,
        options,
        buildTaskLogDetails(task, 'complete-layered-copy', { newObjectId: response.id })
      );
      const layeredCopy = await client.completeLayeredCopy?.(response.id, task, config, {
        ...(preparation ? { preparation } : {}),
        onProgress: (message) => {
          pushLog(
            logs,
            'info',
            `任务 ${task.index} 步骤：${message}`,
            options,
            buildTaskLogDetails(task, 'layered-copy-progress', { newObjectId: response.id })
          );
        }
      });
      if (layeredCopy?.required) {
        assertLayeredCopyCompleted(layeredCopy);
        completedSteps.push(STEP_LAYERED_COPY);
        pushLog(
          logs,
          'success',
          `任务 ${task.index} 已补齐广告组 ${layeredCopy.adsetsCreated} 个，广告 ${layeredCopy.adsCreated} 条`,
          options,
          buildTaskLogDetails(task, 'complete-layered-copy-complete', {
            newObjectId: response.id,
            adsetsCreated: layeredCopy.adsetsCreated,
            adsCreated: layeredCopy.adsCreated
          })
        );
      }

      if (shouldCreateAutomaticRule(config)) {
        failedStep = STEP_RULE;
        pushLog(
          logs,
          'info',
          `任务 ${task.index} 步骤：创建自动规则`,
          options,
          buildTaskLogDetails(task, 'create-rule', { newObjectId: response.id })
        );
        const rule = await client.applyRule(response.id, task, config);
        completedSteps.push(STEP_RULE);
        pushLog(
          logs,
          'success',
          `任务 ${task.index} 已应用规则 ${rule.id}`,
          options,
          buildTaskLogDetails(task, 'create-rule-complete', { newObjectId: response.id, ruleId: rule.id })
        );
      }

      const finishedAt = new Date().toISOString();
      results.push({
        taskId: task.id,
        index: task.index,
        accountId: task.accountId,
        status: 'success',
        sourceName: task.sourceName,
        sourceId: task.sourceId,
        newObjectId: response.id,
        completedSteps: formatCompletedSteps(completedSteps),
        failedStep: '',
        errorMessage: '',
        suggestedAction: '',
        manualReview: false,
        startedAt,
        finishedAt
      });
      pushLog(
        logs,
        'success',
        `任务 ${task.index} 执行成功：${response.id}`,
        options,
        buildTaskLogDetails(task, 'task-success', { newObjectId: response.id })
      );
    } catch (error) {
      const mapped = mapMetaApiError(error);
      const finishedAt = new Date().toISOString();
      const suggestedAction = buildSuggestedAction(failedStep, copiedObjectId, mapped.message);
      results.push({
        taskId: task.id,
        index: task.index,
        accountId: task.accountId,
        status: 'failed',
        sourceName: task.sourceName,
        sourceId: task.sourceId,
        newObjectId: copiedObjectId,
        completedSteps: formatCompletedSteps(completedSteps),
        failedStep,
        errorMessage: mapped.message,
        suggestedAction,
        manualReview: mapped.manualReview,
        startedAt,
        finishedAt
      });
      if (copiedObjectId) {
        pushLog(
          logs,
          'warning',
          `任务 ${task.index} 部分完成：新对象 ${copiedObjectId} 已创建；失败阶段：${failedStep}；建议：${suggestedAction}`,
          options,
          buildTaskLogDetails(task, 'task-partial-failure', { newObjectId: copiedObjectId, failedStep })
        );
      }
      pushLog(
        logs,
        mapped.manualReview ? 'warning' : 'error',
        `任务 ${task.index} 失败：${mapped.message}`,
        options,
        buildTaskLogDetails(task, 'task-failure', { newObjectId: copiedObjectId, failedStep })
      );
      if (isMetaRateLimitError(error)) {
        stoppedByRateLimit = true;
        pushLog(logs, 'warning', 'Meta 多次等待重试后仍触发限流，已停止后续任务，避免继续创建空广告系列', options);
      }
    }
  }

  const success = results.filter((result) => result.status === 'success').length;
  const failed = results.filter((result) => result.status === 'failed').length;
  const skipped = results.filter((result) => result.status === 'skipped').length;
  const partialSuccess = results.filter((result) => result.status === 'failed' && result.newObjectId).length;
  const manualReview = results.filter((result) => result.manualReview).length;
  pushLog(logs, failed === 0 ? 'success' : 'warning', formatExecutionSummary(success, failed, skipped, partialSuccess), options);

  return {
    logs,
    results,
    summary: {
      total: results.length,
      success,
      failed,
      skipped,
      partialSuccess,
      manualReview
    }
  };
}

function formatCreateAdApiCreativeKind(
  kind:
    | 'image'
    | 'video'
    | 'image-carousel'
    | 'video-carousel'
    | 'mixed-carousel'
    | 'flexible-image'
    | 'flexible-video'
    | 'flexible-mixed'
): string {
  return {
    image: '单图片',
    video: '单视频',
    'image-carousel': '图片轮播',
    'video-carousel': '视频轮播',
    'mixed-carousel': '混合轮播',
    'flexible-image': 'Flexible 图片广告',
    'flexible-video': 'Flexible 视频广告',
    'flexible-mixed': 'Flexible 图视频混合广告'
  }[kind];
}

function formatCreateAdApiStageProgress(
  progress: CreateAdApiStageProgress
): { step: string; level: ExecutionLogEntry['level']; message: string } {
  const details = {
    'budget-preflight': {
      step: STEP_API_BUDGET_PREFLIGHT,
      started: '步骤：预算、账户和目标资产预检',
      completed: '预算、账户和目标资产预检通过'
    },
    campaign: {
      step: STEP_API_CAMPAIGN,
      started: '步骤：创建 Campaign',
      completed: 'Campaign 创建完成'
    },
    adset: {
      step: STEP_API_ADSET,
      started: '步骤：创建 Ad Set',
      completed: 'Ad Set 创建完成'
    },
    creative: {
      step: STEP_API_CREATIVE,
      started: '步骤：创建 Creative',
      completed: 'Creative 创建完成'
    },
    ad: {
      step: STEP_API_AD,
      started: '步骤：创建 Ad',
      completed: 'Ad 创建完成'
    },
    'campaign-activation': {
      step: STEP_API_CAMPAIGN,
      started: '步骤：全部广告对象创建成功，启用 Campaign',
      completed: 'Campaign 已启用'
    }
  }[progress.stage];
  return {
    step: details.step,
    level: progress.status === 'completed' ? 'success' : 'info',
    message: details[progress.status]
  };
}

function buildSkippedResult(task: PlannedTask, reason: string): TaskResult {
  const timestamp = new Date().toISOString();
  return {
    taskId: task.id,
    index: task.index,
    accountId: task.accountId,
    status: 'skipped',
    sourceName: task.sourceName,
    sourceId: task.sourceId,
    newObjectId: '',
    completedSteps: '',
    failedStep: STEP_NOT_STARTED,
    errorMessage: reason,
    suggestedAction: buildSkippedSuggestedAction(reason),
    manualReview: false,
    startedAt: timestamp,
    finishedAt: timestamp
  };
}

function formatAccountLabel(task: PlannedTask): string {
  const name = task.accountName?.trim() ?? '';
  return name && name !== task.accountId ? `${name} / ${task.accountId}` : task.accountId;
}

function buildSkippedSuggestedAction(reason: string): string {
  if (reason.includes('用户安全停止')) {
    return '用户已安全停止，本任务未开始。需要继续时只重新执行这些跳过的任务。';
  }

  return '等待 Meta 限流恢复后，只重新执行这些未开始的任务';
}

function formatCompletedSteps(steps: string[]): string {
  return steps.join('、');
}

function formatExecutionSummary(success: number, failed: number, skipped: number, partialSuccess: number): string {
  const base = `执行完成：成功 ${success}，失败 ${failed}，跳过 ${skipped}`;
  if (partialSuccess === 0) {
    return base;
  }

  return `${base}；其中 ${partialSuccess} 条已创建新对象但后续失败，请查看结果明细补处理，避免直接重复复制`;
}

function formatUpdateSuccessLog(taskIndex: number, updateResult: MetaUpdateResponse | void): string {
  if (updateResult?.adSetBudgetSkipped) {
    return `任务 ${taskIndex} 已更新地区、排期与状态；父级广告系列已设置预算，已跳过广告组预算`;
  }

  return `任务 ${taskIndex} 已更新预算、地区、排期与状态`;
}

function formatTaskSource(task: PlannedTask): string {
  const sourceName = task.sourceName.trim() || '未命名源对象';
  return `${formatSourceTypeLabel(task.sourceType)} ${sourceName}（${task.sourceId}）`;
}

function formatCopyInteractionMode(task: PlannedTask): string {
  if (task.copyInteractionMode === 'original-post') {
    return '原帖（复用源帖子，保留互动）';
  }
  if (task.copyInteractionMode === 'non-original-post') {
    return '非原帖（创建新帖子，不继承互动）';
  }
  return '直接复制';
}

function buildTaskLogDetails(
  task: PlannedTask,
  action: string,
  details: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    action,
    taskId: task.id,
    taskIndex: task.index,
    accountId: task.accountId,
    accountName: task.accountName ?? '',
    sourceType: task.sourceType,
    sourceName: task.sourceName,
    sourceId: task.sourceId,
    copyInteractionMode: task.copyInteractionMode,
    ...details
  };
}

function buildSuggestedAction(failedStep: string, newObjectId: string, message: string): string {
  if (failedStep === STEP_PREPARE) {
    return '尚未向 Meta 创建任何对象。请根据错误补齐源帖子读取权限或改用当前支持的单链接、单图、单视频素材后重试。';
  }
  if (failedStep === STEP_RULE) {
    if (isKnownRuleFilterError(message)) {
      return '自动规则未创建，广告本身已在 Meta 创建。请先升级到已修正规则字段的版本，或在 Meta 广告管理器手动为该新对象补规则；不要直接重复复制同一任务，避免生成重复广告。';
    }

    return '自动规则未创建，广告本身已在 Meta 创建。请检查规则模板、Token 权限和 Meta 自动规则页面后补创建规则；不要直接重复复制同一任务，避免生成重复广告。';
  }

  if (!newObjectId) {
    return '未创建新对象，请修正错误后重新执行该任务';
  }

  if (failedStep === STEP_UPDATE) {
    return '新对象已创建，但预算、地区、排期或状态未全部更新。请先在 Meta 检查该新对象，手动修正或删除后再决定是否重跑。';
  }

  if (failedStep === STEP_LAYERED_COPY) {
    return '新对象已创建，但广告组或广告未补齐。请在 Meta 检查并清理该新对象，确认后再重试复制。';
  }

  return '新对象已创建但后续步骤失败。请先在 Meta 检查该新对象，避免直接重复复制。';
}

function isKnownRuleFilterError(message: string): boolean {
  return (
    message.includes('Unrecognized filter field entity_ids') ||
    message.includes('Unrecognized filter field spend') ||
    message.includes('Unrecognized filter field cost_per_inline_link_click') ||
    message.includes('actions:purchase')
  );
}

function pushLog(
  logs: ExecutionLogEntry[],
  level: ExecutionLogEntry['level'],
  message: string,
  options: MetaApiExecutionOptions,
  details?: Record<string, unknown>
) {
  const log = {
    id: `log-${logs.length + 1}`,
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(details ? { details } : {})
  };
  logs.push(log);
  options.onLog?.(log);
}

function assertLayeredCopyCompleted(layeredCopy: MetaLayeredCopyResponse): void {
  if (layeredCopy.adsCreated < 1) {
    throw new MetaApiError('分层复制没有创建任何广告，请检查源广告内容');
  }
}

function isMetaRateLimitError(error: unknown): boolean {
  return error instanceof MetaApiError && (error.status === 429 || [4, 17, 32, 613].includes(error.code));
}
