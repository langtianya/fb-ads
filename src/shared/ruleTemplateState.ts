import type { AutomationConfig, RuleTemplate } from './types.js';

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

const EMPTY_RULE_FILTER_FIELDS = new Set([
  '{{source_type}}.id',
  'entity_type',
  'time_preset'
]);

export function shouldCreateAutomaticRule(config: AutomationConfig): boolean {
  return config.createRules && !isRuleTemplateEmpty(config.ruleTemplate);
}

export function isRuleTemplateEmpty(template: RuleTemplate): boolean {
  return !template.name.trim()
    && !template.applyLevel
    && isEmptyRuleConditionsJson(template.conditionsJson)
    && isEmptyRuleActionJson(template.actionJson);
}

function isEmptyRuleConditionsJson(value: string): boolean {
  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return true;
  }

  const parsed = parseJson(trimmedValue);
  if (parsed === undefined || !isRecord(parsed)) {
    return false;
  }

  const filters = Array.isArray(parsed.filters) ? parsed.filters : [];
  if (filters.some(isRuleMetricFilter)) {
    return false;
  }

  return hasOnlyEmptyRuleConditionKeys(parsed)
    && filters.every(isEmptyRuleScaffoldFilter);
}

function isEmptyRuleActionJson(value: string): boolean {
  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return true;
  }

  const parsed = parseJson(trimmedValue);
  if (parsed === undefined || !isRecord(parsed)) {
    return false;
  }

  return Object.keys(parsed).length === 0;
}

function hasOnlyEmptyRuleConditionKeys(value: Record<string, unknown>): boolean {
  return Object.keys(value).every((key) => key === 'evaluation_type' || key === 'filters');
}

function isEmptyRuleScaffoldFilter(value: unknown): boolean {
  return isRecord(value)
    && typeof value.field === 'string'
    && EMPTY_RULE_FILTER_FIELDS.has(value.field);
}

function isRuleMetricFilter(value: unknown): boolean {
  return isRecord(value)
    && typeof value.field === 'string'
    && RULE_CONDITION_FIELDS.has(value.field);
}

function parseJson(value: string): unknown | undefined {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
