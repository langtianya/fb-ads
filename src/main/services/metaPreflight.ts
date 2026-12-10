import type { AutomationConfig, MetaPreflightReport, PreflightCheck } from '../../shared/types.js';
import { formatObjectLevelLabel, formatSourceTypeLabel } from '../../shared/displayLabels.js';
import { shouldCreateAutomaticRule } from '../../shared/ruleTemplateState.js';
import { validateConfig } from '../domain/validation.js';
import { createAdAccountIds } from '../../shared/createAdAccounts.js';
import { mapMetaApiError } from './metaApi/metaApiErrors.js';
import type { MetaAdAccountProbe, MetaSourceProbe } from './metaApi/metaApiDomainTypes.js';
import { isBlockingValidationError } from '../../shared/directCreateAd.js';

export interface PreflightProbeClient {
  probeAccount(config: AutomationConfig): Promise<MetaAdAccountProbe>;
  probeSource(config: AutomationConfig): Promise<MetaSourceProbe>;
}

export async function runMetaPreflight(
  config: AutomationConfig,
  client: PreflightProbeClient
): Promise<MetaPreflightReport> {
  const checks: PreflightCheck[] = [];
  const liveConfig: AutomationConfig = { ...config, executionMode: 'live' };
  const validationErrors = validateConfig(liveConfig);

  if (validationErrors.some(isBlockingValidationError)) {
    checks.push({
      id: 'basic-config',
      label: '基础配置',
      status: 'failed',
      message: '真实连接前需要补全配置',
      detail: validationErrors.map((error) => error.message).join('；')
    });
    return buildReport(checks);
  }

  checks.push({
    id: 'basic-config',
    label: '基础配置',
    status: validationErrors.length > 0 ? 'warning' : 'success',
    message: validationErrors.length > 0 ? '配置存在可确认的提醒' : '配置字段完整',
    detail: config.operationMode === 'create-ad'
      ? `${validationErrors.length ? `${validationErrors.map((error) => error.message).join('；')}；` : ''}Access Token、目标账户、创建参数、排期和预算字段已通过本地校验`
      : 'Access Token、广告账户、源对象、排期和预算字段已通过本地校验'
  });

  const ids = config.operationMode === 'create-ad' ? createAdAccountIds(config) : [config.accountId];
  for (const accountId of ids) {
    const account = await runAccountCheck({ ...config, accountId }, client, checks);
    if (ids.length > 1) checks[checks.length - 1]!.id += `-${accountId}`;
    if (!account) return buildReport(checks);
  }

  if (config.operationMode === 'copy') {
    const source = await runSourceCheck(config, client, checks);
    if (!source) return buildReport(checks);
  }

  checks.push(buildRuleTemplateCheck(config));
  return buildReport(checks);
}

async function runAccountCheck(
  config: AutomationConfig,
  client: PreflightProbeClient,
  checks: PreflightCheck[]
): Promise<MetaAdAccountProbe | null> {
  try {
    const account = await client.probeAccount(config);
    const label = account.name ? `广告账户：${account.name}` : '广告账户可访问';
    const status = account.account_status === undefined || account.account_status === 1 ? 'success' : 'warning';
    checks.push({
      id: 'account-access',
      label: '广告账户',
      status,
      message: label,
      detail: [
        account.id ? `ID ${account.id}` : '',
        account.currency ? `币种 ${account.currency}` : '',
        account.timezone_name ? `时区 ${account.timezone_name}` : '',
        account.account_status === undefined ? '' : `账户状态 ${account.account_status}`
      ]
        .filter(Boolean)
        .join('；')
    });
    return account;
  } catch (error) {
    const mapped = mapMetaApiError(error);
    checks.push({
      id: 'account-access',
      label: '广告账户',
      status: 'failed',
      message: mapped.message,
      detail: mapped.manualReview ? '需要检查 Token 权限、广告账户授权或 Meta 限流/风控状态' : 'Meta API 账号检查失败'
    });
    return null;
  }
}

async function runSourceCheck(
  config: AutomationConfig,
  client: PreflightProbeClient,
  checks: PreflightCheck[]
): Promise<MetaSourceProbe | null> {
  try {
    const source = await client.probeSource(config);
    if (!source.id) {
      checks.push({
        id: 'source-access',
        label: '源对象',
        status: 'failed',
        message: 'Meta API 未返回源对象 ID',
        detail: '请检查源对象 ID 和源类型是否匹配'
      });
      return null;
    }

    checks.push({
      id: 'source-access',
      label: '源对象',
      status: 'success',
      message: source.name ? `${formatSourceTypeLabel(config.sourceType)}：${source.name}` : `${formatSourceTypeLabel(config.sourceType)}可访问`,
      detail: [
        `ID ${source.id}`,
        source.status ? `状态 ${source.status}` : '',
        source.effective_status ? `有效状态 ${source.effective_status}` : '',
        source.daily_budget ? `预算 ${source.daily_budget}` : ''
      ]
        .filter(Boolean)
        .join('；')
    });
    return source;
  } catch (error) {
    const mapped = mapMetaApiError(error);
    checks.push({
      id: 'source-access',
      label: '源对象',
      status: 'failed',
      message: mapped.message,
      detail: mapped.manualReview ? '需要检查源对象权限、对象是否归属该广告账户或 Meta 风控状态' : 'Meta API 源对象检查失败'
    });
    return null;
  }
}

function buildRuleTemplateCheck(config: AutomationConfig): PreflightCheck {
  if (!shouldCreateAutomaticRule(config)) {
    return {
      id: 'rule-template',
      label: '规则模板',
      status: 'skipped',
      message: '未启用自动规则',
      detail: '执行时不会创建 /adrules_library 规则'
    };
  }

  return {
    id: 'rule-template',
    label: '规则模板',
    status: 'success',
    message: '规则 JSON 可解析',
    detail: `模板 ${config.ruleTemplate.name} 将应用到${formatObjectLevelLabel(config.ruleTemplate.applyLevel)}`
  };
}

function buildReport(checks: PreflightCheck[]): MetaPreflightReport {
  const summary = {
    success: 0,
    warning: 0,
    failed: 0,
    skipped: 0
  };

  for (const check of checks) {
    summary[check.status] += 1;
  }

  return {
    checkedAt: new Date().toISOString(),
    ok: summary.failed === 0,
    checks,
    summary
  };
}
