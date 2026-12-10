import type { AutomationConfig, InitialStatus, TaskPreview } from '../../shared/types.js';
import { createTaskPreview } from '../domain/taskPlanner.js';
import type { MetaSourceProbe } from './metaApi/metaApiDomainTypes.js';
import { isBlockingValidationError } from '../../shared/directCreateAd.js';

export interface MetaAwarePreviewClient {
  probeSource?(config: AutomationConfig): Promise<MetaSourceProbe>;
}

export async function createMetaAwareTaskPreview(
  config: AutomationConfig,
  client: MetaAwarePreviewClient
): Promise<TaskPreview> {
  const basePreview = createTaskPreview(config);
  if (basePreview.validationErrors.some(isBlockingValidationError)) {
    return basePreview;
  }

  if (config.operationMode === 'create-ad') return basePreview;

  if (config.initialStatus === 'INHERITED_FROM_SOURCE') {
    const resolvedStatuses = await resolveInheritedTaskStatuses(config, basePreview, client);
    if (resolvedStatuses.validationErrors.some(isBlockingValidationError)) {
      return {
        ...basePreview,
        tasks: [],
        validationErrors: resolvedStatuses.validationErrors
      };
    }

    const planningStatus = resolvedStatuses.statuses.includes('ACTIVE') ? 'ACTIVE' : 'PAUSED';
    const planningConfig: AutomationConfig = { ...config, initialStatus: planningStatus };
    const plannedPreview = createTaskPreview(planningConfig);

    return {
      ...plannedPreview,
      tasks: plannedPreview.tasks.map((task, index) => ({
        ...task,
        initialStatus: resolvedStatuses.statuses[index] ?? task.initialStatus
      }))
    };
  }

  return basePreview;
}

async function resolveInheritedTaskStatuses(
  config: AutomationConfig,
  preview: TaskPreview,
  client: MetaAwarePreviewClient
): Promise<{ statuses: Array<'PAUSED' | 'ACTIVE'>; validationErrors: TaskPreview['validationErrors'] }> {
  if (!client.probeSource) {
    return {
      statuses: [],
      validationErrors: [{
        field: 'initialStatus',
        message: 'API 模式使用原始状态时，需要先读取源对象实际状态'
      }]
    };
  }

  const statuses: Array<'PAUSED' | 'ACTIVE'> = [];
  const validationErrors: TaskPreview['validationErrors'] = [];
  for (const task of preview.tasks) {
    const source = await client.probeSource({
      ...config,
      accountId: task.accountId,
      sourceId: task.sourceId,
      sourceType: task.sourceType
    });
    const status = readSourceInitialStatus(source);
    if (!status) {
      validationErrors.push({
        field: 'initialStatus',
        message: `源对象 ${task.sourceId} 未返回可继承的启用/暂停状态`
      });
      continue;
    }
    statuses.push(status);
  }

  return { statuses, validationErrors };
}

function readSourceInitialStatus(source: MetaSourceProbe): Extract<InitialStatus, 'PAUSED' | 'ACTIVE'> | null {
  for (const value of [source.configured_status, source.status, source.effective_status]) {
    const normalized = value?.toUpperCase();
    if (normalized === 'PAUSED' || normalized === 'ACTIVE') {
      return normalized;
    }
  }
  return null;
}
