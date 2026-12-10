import type { AutomationConfig } from '../shared/types.js';
import { normalizeRuleScheduleType } from '../shared/ruleSchedule.js';

export interface RuleTemplateFrameOption {
  label: string;
  value: string;
  disabled?: boolean;
  hidden?: boolean;
}

export type RuleEditorMode = 'basic' | 'advanced';

export interface RuleEditorModeOption {
  label: string;
  value: RuleEditorMode;
  checked: boolean;
}

export type RulePublicationMode = 'local_only' | 'facebook_disabled' | 'facebook_enabled';

export interface RulePublicationOption {
  label: string;
  description: string;
  value: RulePublicationMode;
  checked: boolean;
}

export interface RuleConditionDraft {
  metric: string;
  operator: string;
  value: string;
  timeRange: string;
}

export interface RuleNotificationState {
  facebookEnabled: boolean;
  recipientId: string;
  recipientName: string;
}

export interface RuleTemplateFrameState {
  title: string;
  description: string;
  name: string;
  publicationTitle: string;
  publicationOptions: RulePublicationOption[];
  submitButtonLabel: string;
  applyObjectOptions: RuleTemplateFrameOption[];
  actionOptions: RuleTemplateFrameOption[];
  action: string;
  enabled: boolean;
  notification: RuleNotificationState;
  conditionMetricOptions: RuleTemplateFrameOption[];
  conditionOperatorOptions: RuleTemplateFrameOption[];
  condition: RuleConditionDraft;
  conditions: RuleConditionDraft[];
  conditionValue: string;
  timeRangeOptions: RuleTemplateFrameOption[];
  scheduleOptions: Array<{
    id: string;
    label: string;
    description: string;
    value: string;
    checked: boolean;
  }>;
  advanced: {
    conditionsJson: string;
    actionJson: string;
  };
}

const CONDITION_METRIC_OPTIONS: RuleTemplateFrameOption[] = [
  { label: '已花费', value: 'spent' },
  { label: '总花费', value: 'total_spent' },
  { label: '总展示量', value: 'impressions' },
  { label: '千次展示费用', value: 'cpm' },
  { label: '单次链接点击费用', value: 'cost_per_link_click' },
  { label: '点击率', value: 'ctr' }
];

const CONDITION_OPERATOR_OPTIONS: RuleTemplateFrameOption[] = [
  { label: '大于', value: 'greater_than' },
  { label: '小于', value: 'less_than' }
];

const DEFAULT_RULE_CONDITION_DRAFT: RuleConditionDraft = {
  metric: '',
  operator: '',
  value: '',
  timeRange: 'today'
};

const RULE_CONDITION_FIELDS = new Set([
  'spent',
  'spend',
  'total_spent',
  'impressions',
  'cpm',
  'cost_per_inline_link_click',
  'cost_per_link_click',
  'ctr'
]);

const RULE_ACTION_LABELS_BY_APPLY_LEVEL: Record<string, { pause: string; activate: string }> = {
  campaign: { pause: '关闭广告系列', activate: '开启广告系列' },
  adset: { pause: '关闭广告组', activate: '开启广告组' },
  ad: { pause: '关闭广告', activate: '开启广告' }
};

const EXECUTION_TYPE_BY_ACTION: Record<string, string> = {
  pause_adset: 'PAUSE',
  activate_adset: 'UNPAUSE',
  send_notification: 'NOTIFICATION'
};

const ACTION_BY_EXECUTION_TYPE: Record<string, string> = {
  PAUSE: 'pause_adset',
  UNPAUSE: 'activate_adset',
  NOTIFICATION: 'send_notification'
};

const RATE_BASED_RULE_CONDITION_FIELDS = new Set([
  'cpm',
  'cost_per_link_click',
  'cost_per_inline_link_click',
  'ctr'
]);

const DEFAULT_IMPRESSIONS_GUARD: RuleConditionDraft = {
  metric: 'impressions',
  operator: 'greater_than',
  value: '8000',
  timeRange: 'today'
};

const RULE_OPERATOR_BY_DRAFT: Record<string, string> = {
  greater_than: 'GREATER_THAN',
  less_than: 'LESS_THAN'
};

const DRAFT_OPERATOR_BY_RULE: Record<string, string> = {
  GREATER_THAN: 'greater_than',
  LESS_THAN: 'less_than'
};

export function buildRuleEditorModeOptions(advancedOpen: boolean): RuleEditorModeOption[] {
  return [
    { label: '基础模式', value: 'basic', checked: !advancedOpen },
    { label: '高级模式', value: 'advanced', checked: advancedOpen }
  ];
}

export function resolveRulePublicationMode(config: AutomationConfig): RulePublicationMode {
  if (!config.createRules) {
    return 'local_only';
  }

  return config.ruleTemplate.enabled ? 'facebook_enabled' : 'facebook_disabled';
}

export function buildRulePublicationOptions(config: AutomationConfig): RulePublicationOption[] {
  const mode = resolveRulePublicationMode(config);
  return [
    {
      label: '仅保存模板',
      description: '不添加到 Facebook',
      value: 'local_only',
      checked: mode === 'local_only'
    },
    {
      label: '添加后停用',
      description: '创建但不检查',
      value: 'facebook_disabled',
      checked: mode === 'facebook_disabled'
    },
    {
      label: '添加后启用',
      description: '按排期检查',
      value: 'facebook_enabled',
      checked: mode === 'facebook_enabled'
    }
  ];
}

export function buildRuleTemplateFrameState(config: AutomationConfig): RuleTemplateFrameState {
  const conditions = readRuleConditionDrafts(config.ruleTemplate.conditionsJson);
  const condition = conditions[0] ?? createDefaultRuleConditionDraft();
  const action = readRuleActionValue(config.ruleTemplate.actionJson);
  const schedule = normalizeRuleScheduleType(config.ruleTemplate.schedule);

  return {
    title: '创建自定义规则',
    description: '创建规则，自动更新广告系列、广告组或广告的设置。',
    name: config.ruleTemplate.name,
    publicationTitle: 'Facebook 自动规则',
    publicationOptions: buildRulePublicationOptions(config),
    submitButtonLabel: '保存规则',
    applyObjectOptions: [
      { label: '', value: '', disabled: true, hidden: true },
      { label: '投放中的全部广告系列', value: 'campaign' },
      { label: '投放中的全部广告组', value: 'adset' },
      { label: '投放中的全部广告', value: 'ad' }
    ],
    actionOptions: [
      { label: '', value: '', disabled: true, hidden: true },
      ...buildRuleActionOptions(config.ruleTemplate.applyLevel)
    ],
    action,
    enabled: config.ruleTemplate.enabled,
    notification: {
      facebookEnabled: true,
      recipientId: config.facebookUserId.trim(),
      recipientName: config.facebookUserName.trim() || config.facebookUserId.trim() || '当前授权用户'
    },
    conditionMetricOptions: [
      { label: '', value: '', disabled: true, hidden: true },
      ...CONDITION_METRIC_OPTIONS
    ],
    conditionOperatorOptions: [
      { label: '', value: '', disabled: true, hidden: true },
      ...CONDITION_OPERATOR_OPTIONS
    ],
    condition,
    conditions,
    conditionValue: condition.value,
    timeRangeOptions: [
      { label: '37个月(最大范围)', value: 'maximum' },
      { label: '今天', value: 'today' },
      { label: '昨天', value: 'yesterday' },
      { label: '过去2天,不包括今天', value: 'last_2_days_excluding_today' },
      { label: '过去3天,不包括今天', value: 'last_3_days_excluding_today' },
      { label: '过去7天,不包括今天', value: 'last_7_days_excluding_today' },
      { label: '过去14天,不包括今天', value: 'last_14_days_excluding_today' },
      { label: '过去28天,不包括今天', value: 'last_28_days_excluding_today' },
      { label: '过去30天,不包括今天', value: 'last_30_days_excluding_today' },
      { label: '包括今天', value: 'including_today_header', disabled: true },
      { label: '过去2天,包括今天', value: 'last_2_days_including_today' },
      { label: '过去3天,包括今天', value: 'last_3_days_including_today' },
      { label: '过去7天,包括今天', value: 'last_7_days_including_today' },
      { label: '过去14天,包括今天', value: 'last_14_days_including_today' },
      { label: '过去28天,包括今天', value: 'last_28_days_including_today' },
      { label: '过去30天,包括今天', value: 'last_30_days_including_today' },
      { label: '过去7天', value: 'last_7_days_header', disabled: true },
      { label: '过去14天到过去7天', value: 'last_14_days_to_last_7_days' },
      { label: '过去30天到过去7天', value: 'last_30_days_to_last_7_days' },
      { label: '过去60天到过去7天', value: 'last_60_days_to_last_7_days' },
      { label: '过去120天到过去7天', value: 'last_120_days_to_last_7_days' },
      { label: '过去180天到过去7天', value: 'last_180_days_to_last_7_days' },
      { label: '37个月(最大范围)到过去7天', value: 'maximum_to_last_7_days' },
      { label: '过去28天', value: 'last_28_days_header', disabled: true },
      { label: '过去60天到过去28天', value: 'last_60_days_to_last_28_days' },
      { label: '过去120天到过去28天', value: 'last_120_days_to_last_28_days' },
      { label: '过去180天到过去28天', value: 'last_180_days_to_last_28_days' },
      { label: '37个月(最大范围)到过去28天', value: 'maximum_to_last_28_days' }
    ],
    scheduleOptions: [
      {
        id: 'continuous',
        label: '长期',
        description: '通常每30-60分钟运行一次。',
        value: 'SEMI_HOURLY',
        checked: schedule === 'SEMI_HOURLY'
      },
      {
        id: 'daily',
        label: '每天',
        description: '每天北京时间00:00-01:00运行。',
        value: 'DAILY',
        checked: schedule === 'DAILY'
      }
    ],
    advanced: {
      conditionsJson: config.ruleTemplate.conditionsJson,
      actionJson: config.ruleTemplate.actionJson
    }
  };
}

export function buildRuleActionJson(action: string): string {
  const executionType = EXECUTION_TYPE_BY_ACTION[action];
  return JSON.stringify(
    executionType ? { execution_type: executionType } : {},
    null,
    2
  );
}

function buildRuleActionOptions(applyLevel: string): RuleTemplateFrameOption[] {
  const labels = RULE_ACTION_LABELS_BY_APPLY_LEVEL[applyLevel] ?? {
    pause: '关闭投放对象',
    activate: '开启投放对象'
  };

  return [
    { label: labels.pause, value: 'pause_adset' },
    { label: labels.activate, value: 'activate_adset' },
    { label: '只发送通知', value: 'send_notification' }
  ];
}

export function buildRuleConditionJson(currentConditionsJson: string, draft: RuleConditionDraft): string {
  return buildRuleConditionsJson(currentConditionsJson, [draft]);
}

export function addRuleConditionJson(currentConditionsJson: string, draft: RuleConditionDraft): string {
  const normalizedDraft = normalizeRuleConditionDraft(draft);
  const existingDrafts = readRuleConditionDrafts(currentConditionsJson);
  const existingIndex = existingDrafts.findIndex((condition) => condition.metric === normalizedDraft.metric);
  const nextDrafts = existingIndex === -1
    ? [...existingDrafts, normalizedDraft]
    : existingDrafts.map((condition, index) => index === existingIndex ? normalizedDraft : condition);

  return buildRuleConditionsJson(currentConditionsJson, withAutomaticImpressionsGuard(nextDrafts));
}

export function removeRuleConditionJson(currentConditionsJson: string, index: number): string {
  const nextDrafts = readRuleConditionDrafts(currentConditionsJson).filter((_, currentIndex) => currentIndex !== index);
  return buildRuleConditionsJson(currentConditionsJson, nextDrafts);
}

export function updateRuleConditionJson(currentConditionsJson: string, index: number, draft: RuleConditionDraft): string {
  const nextDrafts = readRuleConditionDrafts(currentConditionsJson).map((condition, currentIndex) =>
    currentIndex === index ? draft : condition
  );
  return buildRuleConditionsJson(currentConditionsJson, withAutomaticImpressionsGuard(nextDrafts));
}

export function createDefaultRuleConditionDraft(value = ''): RuleConditionDraft {
  return {
    ...DEFAULT_RULE_CONDITION_DRAFT,
    value
  };
}

export function isRuleConditionValueValid(value: string): boolean {
  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return false;
  }

  const numericValue = Number(trimmedValue);
  return Number.isFinite(numericValue) && numericValue >= 0;
}

export function formatRuleConditionChip(draft: RuleConditionDraft): string {
  const normalizedDraft = normalizeRuleConditionDraft(draft);
  const metricLabel = CONDITION_METRIC_OPTIONS.find((option) => option.value === normalizedDraft.metric)?.label
    ?? normalizedDraft.metric;
  const operatorLabel = normalizedDraft.operator === 'less_than' ? '<' : '>';
  return `${metricLabel}： ${operatorLabel} ${formatConditionDisplayValue(normalizedDraft)}`;
}

export function readRuleConditionDrafts(conditionsJson: string): RuleConditionDraft[] {
  const spec = parseRuleEvaluationSpec(conditionsJson);
  const filters = Array.isArray(spec.filters) ? spec.filters : [];
  const timeRangeFilter = filters.find((filter) => isRuleFilterWithField(filter, 'time_preset'));
  const timeRange = readTimeRange(timeRangeFilter);
  return filters
    .filter(isRuleMetricFilter)
    .map((filter) => normalizeRuleConditionDraft({
      metric: readConditionMetric(filter),
      operator: readConditionOperator(filter),
      value: readConditionValue(filter),
      timeRange
    }));
}

function buildRuleConditionsJson(currentConditionsJson: string, drafts: RuleConditionDraft[]): string {
  const currentSpec = parseRuleEvaluationSpec(currentConditionsJson);
  const filters = Array.isArray(currentSpec.filters) ? currentSpec.filters : createDefaultRuleFilters();
  const preservedFilters = filters.filter((filter) => !isRuleConditionFilter(filter));
  const normalizedDrafts = drafts
    .map((item) => normalizeRuleConditionDraft(item))
    .filter(isCompleteRuleConditionDraft);
  const timeRange = normalizedDrafts[normalizedDrafts.length - 1]?.timeRange
    ?? readRuleTimeRange(currentConditionsJson);

  return JSON.stringify(
    {
      ...currentSpec,
      evaluation_type: typeof currentSpec.evaluation_type === 'string' ? currentSpec.evaluation_type : 'SCHEDULE',
      filters: [
        ...preservedFilters,
        {
          field: 'time_preset',
          operator: 'EQUAL',
          value: timeRange.toUpperCase()
        },
        ...normalizedDrafts.map((item) => ({
          field: item.metric,
          operator: RULE_OPERATOR_BY_DRAFT[item.operator] ?? 'GREATER_THAN',
          value: parseConditionValue(item.value)
        }))
      ]
    },
    null,
    2
  );
}

export function readRuleConditionDraft(conditionsJson: string): RuleConditionDraft {
  return readRuleConditionDrafts(conditionsJson)[0] ?? createDefaultRuleConditionDraft();
}

export function readRuleActionValue(actionJson: string): string {
  const spec = parseRuleActionSpec(actionJson);
  const executionType = typeof spec.execution_type === 'string' ? spec.execution_type.toUpperCase() : '';
  return ACTION_BY_EXECUTION_TYPE[executionType] ?? '';
}

function readRuleTimeRange(conditionsJson: string): string {
  const spec = parseRuleEvaluationSpec(conditionsJson);
  const filters = Array.isArray(spec.filters) ? spec.filters : [];
  return readTimeRange(filters.find((filter) => isRuleFilterWithField(filter, 'time_preset')));
}

function normalizeRuleConditionDraft(draft: Partial<RuleConditionDraft>): RuleConditionDraft {
  const metric = typeof draft.metric === 'string' && CONDITION_METRIC_OPTIONS.some((option) => option.value === draft.metric)
    ? draft.metric
    : DEFAULT_RULE_CONDITION_DRAFT.metric;
  const operator = typeof draft.operator === 'string' && CONDITION_OPERATOR_OPTIONS.some((option) => option.value === draft.operator)
    ? draft.operator
    : DEFAULT_RULE_CONDITION_DRAFT.operator;
  const value = typeof draft.value === 'string' && draft.value.trim() ? draft.value.trim() : DEFAULT_RULE_CONDITION_DRAFT.value;
  const timeRange = typeof draft.timeRange === 'string' && draft.timeRange.trim()
    ? draft.timeRange.trim().toLowerCase()
    : DEFAULT_RULE_CONDITION_DRAFT.timeRange;

  return { metric, operator, value, timeRange };
}

function parseRuleEvaluationSpec(value: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(value) as unknown;
    return isRecord(parsed) ? parsed : { evaluation_type: 'SCHEDULE', filters: createDefaultRuleFilters() };
  } catch {
    return { evaluation_type: 'SCHEDULE', filters: createDefaultRuleFilters() };
  }
}

function parseRuleActionSpec(value: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(value) as unknown;
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function isCompleteRuleConditionDraft(draft: RuleConditionDraft): boolean {
  return Boolean(draft.metric && draft.operator && isRuleConditionValueValid(draft.value));
}

function createDefaultRuleFilters(): Array<Record<string, unknown>> {
  return [
    { field: '{{source_type}}.id', operator: 'IN', value: ['{{object_id}}'] },
    { field: 'entity_type', operator: 'EQUAL', value: '{{level}}' }
  ];
}

function isRuleConditionFilter(value: unknown): boolean {
  return isRuleFilterWithField(value, 'time_preset') || isRuleMetricFilter(value);
}

function isRuleMetricFilter(value: unknown): value is Record<string, unknown> & { field: string } {
  return isRecord(value) && typeof value.field === 'string' && RULE_CONDITION_FIELDS.has(value.field);
}

function isRuleFilterWithField(value: unknown, field: string): value is Record<string, unknown> {
  return isRecord(value) && value.field === field;
}

function readConditionMetric(filter: unknown): string {
  if (!isRuleMetricFilter(filter)) {
    return DEFAULT_RULE_CONDITION_DRAFT.metric;
  }

  if (filter.field === 'spend') {
    return 'spent';
  }

  if (filter.field === 'cost_per_inline_link_click') {
    return 'cost_per_link_click';
  }

  return filter.field;
}

function readConditionOperator(filter: unknown): string {
  if (!isRecord(filter) || typeof filter.operator !== 'string') {
    return DEFAULT_RULE_CONDITION_DRAFT.operator;
  }

  return DRAFT_OPERATOR_BY_RULE[filter.operator] ?? DEFAULT_RULE_CONDITION_DRAFT.operator;
}

function readConditionValue(filter: unknown): string {
  if (!isRecord(filter)) {
    return DEFAULT_RULE_CONDITION_DRAFT.value;
  }

  return typeof filter.value === 'number' || typeof filter.value === 'string'
    ? String(filter.value)
    : DEFAULT_RULE_CONDITION_DRAFT.value;
}

function readTimeRange(filter: unknown): string {
  if (!isRecord(filter) || typeof filter.value !== 'string') {
    return DEFAULT_RULE_CONDITION_DRAFT.timeRange;
  }

  return filter.value.toLowerCase();
}

function formatConditionDisplayValue(draft: RuleConditionDraft): string {
  if (draft.metric === 'impressions') {
    return draft.value;
  }
  return draft.metric === 'ctr' ? `${draft.value}%` : `¥${draft.value}`;
}

function withAutomaticImpressionsGuard(drafts: RuleConditionDraft[]): RuleConditionDraft[] {
  const normalizedDrafts = drafts.map((draft) => normalizeRuleConditionDraft(draft));
  const hasRateBasedCondition = normalizedDrafts.some((draft) => RATE_BASED_RULE_CONDITION_FIELDS.has(draft.metric));
  const hasImpressionsGuard = normalizedDrafts.some((draft) => draft.metric === 'impressions');
  if (!hasRateBasedCondition || hasImpressionsGuard) {
    return normalizedDrafts;
  }

  const firstRateBasedIndex = normalizedDrafts.findIndex((draft) => RATE_BASED_RULE_CONDITION_FIELDS.has(draft.metric));
  const guard = {
    ...DEFAULT_IMPRESSIONS_GUARD,
    timeRange: normalizedDrafts[firstRateBasedIndex]?.timeRange ?? DEFAULT_IMPRESSIONS_GUARD.timeRange
  };
  return [
    ...normalizedDrafts.slice(0, firstRateBasedIndex),
    guard,
    ...normalizedDrafts.slice(firstRateBasedIndex)
  ];
}

function parseConditionValue(value: string): number | string {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
