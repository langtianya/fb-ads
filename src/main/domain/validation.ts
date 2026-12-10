import { validateDirectCreateAd } from '../../shared/directCreateAd.js';
import { shouldCreateAutomaticRule } from '../../shared/ruleTemplateState.js';
import { resolveSourceIdForAccount, resolveTargetAccountIds } from '../../shared/sourceMapping.js';
import type { AutomationConfig, ValidationError } from '../../shared/types.js';
import { apiScheduleTime } from './apiScheduleTime.js';
import { createAdAccountIds, configForCreateAdAccount } from '../../shared/createAdAccounts.js';
export { defaultAutomationConfig } from '../../shared/defaultConfig.js';

const RULE_APPLY_LEVELS = new Set(['campaign', 'adset', 'ad']);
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

export function validateConfig(config: AutomationConfig): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!['original-post', 'non-original-post'].includes(config.copyInteractionMode)) {
    errors.push({ field: 'copyInteractionMode', message: '请选择原帖或非原帖复制' });
  }

  const createAdMode = config.operationMode === 'create-ad';
  if (createAdMode) {
    errors.push(...validateDirectCreateAd(config, config.createAdApi));
    if (config.targetAccountIds.length && !config.targetAccountIds.includes(config.createAdApi.targetAccountId)) {
      errors.push({ field: 'createAdApi', message: '当前表单账户不在已选账户中，请重新选择广告账户' });
    }
    for (const id of createAdAccountIds(config)) {
      if (id === config.createAdApi.targetAccountId) continue;
      const accountConfig = configForCreateAdAccount(config, id);
      errors.push(...validateDirectCreateAd(accountConfig, accountConfig.createAdApi)
        .map(error => ({ ...error, message: `${id}：${error.message}` })));
      if (!accountConfig.currency || !accountConfig.timezone) {
        errors.push({ field: 'createAdAccounts', message: `${id}：请重新查询账户币种和时区` });
      } else {
        try {
          const start = Date.parse(apiScheduleTime(config.startTime, accountConfig.timezone));
          if (config.executionMode === 'live' && start <= Date.now()) throw new Error('开始时间必须晚于当前时间');
        } catch (error) {
          errors.push({ field: 'startTime', message: `${id}：${(error as Error).message}` });
        }
      }
    }
  }

  if (config.budgetLevel === 'campaign') {
    if (!createAdMode && config.sourceType !== 'campaign') {
      errors.push({
        field: 'budgetLevel',
        message: '复制广告组不支持广告系列预算，请改用广告组预算'
      });
    } else if (!createAdMode) {
      errors.push({
        field: 'budgetLevel',
        message: 'Meta API 复制不支持修改广告系列预算'
      });
    }
  }

  if (config.executionMode === 'live' && !config.accessToken.trim()) {
    errors.push({
      field: 'accessToken',
      message: '真实执行需要填写 Access Token 或完成 Facebook 授权。'
    });
  }

  const accountIds = createAdMode
    ? createAdAccountIds(config)
    : resolveTargetAccountIds(config);
  if (accountIds.length === 0) {
    errors.push({ field: 'accountId', message: '请至少选择一个广告账户' });
  }

  if (!createAdMode) {
    if (accountIds.length === 0 && !config.sourceId.trim()) {
      errors.push({ field: 'sourceId', message: '源对象 ID 必填' });
    } else if (accountIds.some((accountId) => !resolveSourceIdForAccount(config, accountId, accountIds))) {
      errors.push({ field: 'sourceId', message: '每个已选广告账户都必须填写对应的源对象 ID' });
    }
  }

  if (createAdMode && config.createAdObjective !== 'sales' && config.createAdObjective !== 'engagement') {
    errors.push({ field: 'createAdObjective', message: '创建广告类型只能选择“销量”或“互动”' });
  }

  if (createAdMode && !isAllowedCreateAdConversionLocation(config)) {
    errors.push({
      field: 'createAdConversionLocation',
      message: config.createAdObjective === 'engagement'
        ? '创建互动广告的转化发生位置只能选择“网站”或“Instagram 或 Facebook”'
        : '创建销量广告的转化发生位置当前只能选择“网站”'
    });
  }

  if (createAdMode && !['page-visits', 'page-likes'].includes(config.createAdPerformanceGoal)) {
    errors.push({ field: 'createAdPerformanceGoal', message: '请选择有效的成效目标' });
  }


  if (
    createAdMode &&
    config.createAdObjective === 'engagement' &&
    config.createAdConversionLocation === 'instagram-or-facebook' &&
    !config.createAdSalesRegion.some((value) => value.trim().length > 0)
  ) {
    errors.push({
      field: 'createAdSalesRegion',
      message: '创建互动广告选择 Instagram 或 Facebook 时需要填写地区'
    });
  }

  if (!Number.isInteger(config.copyCount) || config.copyCount < 1) {
    errors.push({ field: 'copyCount', message: '复制数量必须大于 0' });
  }

  if (!Number.isFinite(config.budget) || config.budget <= 0) {
    errors.push({ field: 'budget', message: '预算必须大于 0' });
  }

  let startTime = new Date(NaN);
  let scheduleError = '';
  try {
    startTime = new Date(apiScheduleTime(config.startTime, config.timezone));
  } catch (error) { scheduleError = error instanceof Error ? error.message : '开始时间格式无效'; }
  if (!config.startTime.trim() || Number.isNaN(startTime.getTime())) {
    errors.push({ field: 'startTime', message: scheduleError || '开始时间格式无效' });
  } else if (config.executionMode === 'live' && startTime.getTime() <= Date.now()) {
    errors.push({ field: 'startTime', message: '真实执行的开始时间必须晚于当前时间' });
  }

  if (config.proxy.enabled) {
    if (!config.proxy.host.trim()) {
      errors.push({ field: 'proxy.host', message: '启用代理后必须填写代理主机' });
    }

    if (!Number.isInteger(config.proxy.port) || config.proxy.port < 1 || config.proxy.port > 65535) {
      errors.push({ field: 'proxy.port', message: '代理端口必须在 1-65535 之间' });
    }
  }

  if (shouldCreateAutomaticRule(config)) {
    if (!config.ruleTemplate.name.trim()) {
      errors.push({ field: 'ruleTemplate.name', message: '请填写规则名称' });
    }

    if (!RULE_APPLY_LEVELS.has(config.ruleTemplate.applyLevel)) {
      errors.push({ field: 'ruleTemplate.applyLevel', message: '请选择规则应用对象' });
    }

    const conditions = parseJson(config.ruleTemplate.conditionsJson, 'ruleTemplate.conditionsJson', '规则条件 JSON 无效', errors);
    if (conditions !== undefined && !hasRuleMetricCondition(conditions)) {
      errors.push({ field: 'ruleTemplate.conditionsJson', message: '请至少添加一个规则条件' });
    }
    if (conditions !== undefined && hasNegativeRuleMetricConditionValue(conditions)) {
      errors.push({ field: 'ruleTemplate.conditionsJson', message: '规则条件指标值不能为负数' });
    }

    const action = parseJson(config.ruleTemplate.actionJson, 'ruleTemplate.actionJson', '规则动作 JSON 无效', errors);
    if (action !== undefined && !hasRuleExecutionType(action)) {
      errors.push({ field: 'ruleTemplate.actionJson', message: '请选择规则操作' });
    }
  }

  return errors;
}

function isAllowedCreateAdConversionLocation(config: AutomationConfig): boolean {
  if (config.createAdObjective === 'engagement') {
    return config.createAdConversionLocation === 'website' ||
      config.createAdConversionLocation === 'instagram-or-facebook';
  }
  return config.createAdConversionLocation === 'website';
}


function parseJson(
  value: string,
  field: ValidationError['field'],
  message: string,
  errors: ValidationError[]
): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    errors.push({ field, message });
    return undefined;
  }
}

function hasRuleMetricCondition(value: unknown): boolean {
  if (!isRecord(value) || !Array.isArray(value.filters)) {
    return false;
  }

  return value.filters.some((filter) =>
    isRecord(filter) && typeof filter.field === 'string' && RULE_CONDITION_FIELDS.has(filter.field)
  );
}

function hasNegativeRuleMetricConditionValue(value: unknown): boolean {
  if (!isRecord(value) || !Array.isArray(value.filters)) {
    return false;
  }

  return value.filters.some((filter) => {
    if (!isRecord(filter) || typeof filter.field !== 'string' || !RULE_CONDITION_FIELDS.has(filter.field)) {
      return false;
    }

    const numericValue = readRuleConditionNumericValue(filter.value);
    return numericValue !== null && numericValue < 0;
  });
}

function readRuleConditionNumericValue(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === 'string' && value.trim()) {
    const numericValue = Number(value.trim());
    return Number.isFinite(numericValue) ? numericValue : null;
  }

  return null;
}

function hasRuleExecutionType(value: unknown): boolean {
  return isRecord(value) && typeof value.execution_type === 'string' && value.execution_type.trim() !== '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
