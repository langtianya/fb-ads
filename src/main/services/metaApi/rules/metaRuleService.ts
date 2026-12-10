import type { AutomationConfig, PlannedTask, SourceType } from '../../../../shared/types.js';
import { withRuleNotificationRecipient } from '../../../../shared/ruleActionSpec.js';
import { buildRuleScheduleSpec } from '../../../../shared/ruleSchedule.js';
import type { MetaGraphGatewayLike } from '../metaGraphGateway.js';
import { MetaApiError } from '../metaApiErrors.js';
import type { MetaRequest } from '../metaApiContracts.js';
import type { MetaRuleResponse } from '../metaApiDomainTypes.js';

export class MetaRuleService {
  constructor(private readonly gateway: MetaGraphGatewayLike) {}

  async applyRule(newObjectId: string, task: PlannedTask, config: AutomationConfig): Promise<MetaRuleResponse> {
    const body = await this.gateway.request(buildMetaRuleApplyRequest(newObjectId, task, config), config);
    if (!body.id) throw new MetaApiError('Meta API 未返回规则 ID');
    return { id: body.id };
  }
}

export function buildMetaRuleApplyRequest(newObjectId: string, task: PlannedTask, config: AutomationConfig): MetaRequest {
  const context = { object_id: newObjectId, source_id: task.sourceId, account_id: task.accountId, level: config.ruleTemplate.applyLevel.toUpperCase(), source_type: task.sourceType };
  const payload: Record<string, unknown> = {
    name: config.ruleTemplate.name,
    evaluation_spec: normalizeRuleEvaluationSpec(parseTemplateJson(config.ruleTemplate.conditionsJson, context), task.sourceType),
    execution_spec: withRuleNotificationRecipient(parseTemplateJson(config.ruleTemplate.actionJson, context), config.facebookUserId),
    status: config.ruleTemplate.enabled ? 'ENABLED' : 'DISABLED'
  };
  const schedule = buildRuleScheduleSpec(config.ruleTemplate.schedule);
  if (schedule) payload.schedule_spec = schedule;
  return { method: 'POST', url: `${task.accountId}/adrules_library`, payload };
}

function parseTemplateJson(value: string, context: Record<string, string>): unknown {
  return JSON.parse(value.replace(/\{\{([a-z_]+)\}\}/g, (match, key: string) => context[key] ?? match)) as unknown;
}
function normalizeRuleEvaluationSpec(value: unknown, sourceType: SourceType): unknown {
  if (!isRecord(value) || !Array.isArray(value.filters)) return value;
  return { ...value, filters: value.filters.filter((filter) => !isRecord(filter) || filter.field !== 'actions:purchase').map((filter) => normalizeRuleFilter(filter, sourceType)) };
}
function normalizeRuleFilter(value: unknown, sourceType: SourceType): unknown {
  if (!isRecord(value)) return value;
  const field = value.field === 'entity_ids' ? `${sourceType}.id` : value.field === 'spend' ? 'spent' : value.field === 'cost_per_inline_link_click' ? 'cost_per_link_click' : value.field;
  const filterValue = value.field === 'entity_type' && typeof value.value === 'string' ? value.value.toUpperCase() : value.value;
  return { ...value, field, value: filterValue };
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
