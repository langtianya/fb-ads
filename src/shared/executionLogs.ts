import type { ExecutionLogEntry } from './types.js';
import { formatRetryProgressLog } from './retryLogs.js';

export const META_RATE_LIMIT_WAIT_LOG_ID = 'meta-rate-limit-wait';
export const META_USAGE_NEAR_LIMIT_THRESHOLD = 80;
export const META_USAGE_LIMIT_THRESHOLD = 100;

export interface MetaUsageValues {
  callCount?: number;
  totalTime?: number;
  totalCpuTime?: number;
}

export interface MetaAdAccountUsageValues extends MetaUsageValues {
  accountUtilization?: number;
}

export interface MetaBusinessUseCaseUsageValues extends MetaUsageValues {
  type: string;
  estimatedTimeToRegainAccessMinutes?: number;
}

export interface MetaUsageSnapshot {
  maxPercentage: number;
  retryAfterSeconds: number;
  app?: MetaUsageValues;
  adAccount?: MetaAdAccountUsageValues;
  businessUseCases: MetaBusinessUseCaseUsageValues[];
}

export interface MetaRateLimitWaitLogInput {
  method: 'GET' | 'POST';
  waitMs: number;
  waitUntil: string;
}

export interface MetaRateLimitRetryLogInput {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  status: number;
  code: number;
  subcode: number;
  message: string;
  waitMs: number;
  waitUntil: string;
  attempt: number;
  maxAttempts: number;
}

export interface MetaUsageLogInput {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  status: number;
  snapshot: MetaUsageSnapshot;
}

interface MetaUsageDisplaySignal {
  kind: 'usage' | 'retry-after';
  value: number;
}

export function buildMetaRateLimitWaitLog(
  wait: MetaRateLimitWaitLogInput,
  timestamp = new Date().toISOString()
): ExecutionLogEntry {
  return {
    id: META_RATE_LIMIT_WAIT_LOG_ID,
    timestamp,
    level: 'warning',
    message: `Meta API 内部节流等待，下一次 ${wait.method} 请求倒计时结束后继续`,
    waitUntil: wait.waitUntil,
    waitMs: wait.waitMs
  };
}

export function buildMetaRateLimitRetryLog(
  retry: MetaRateLimitRetryLogInput,
  timestamp = new Date().toISOString()
): ExecutionLogEntry {
  return {
    id: retry.id,
    timestamp,
    level: 'warning',
    message: formatRetryProgressLog(
      [
        `Meta 返回限流：${retry.message}`,
        `code=${retry.code}`,
        `subcode=${retry.subcode}`
      ].join('；') +
        `。等待约 ${formatDurationMinutes(retry.waitMs)}后重试当前请求（${retry.method} ${retry.path}）`,
      {
        attempt: retry.attempt,
        maxAttempts: retry.maxAttempts
      }
    ),
    waitUntil: retry.waitUntil,
    waitMs: retry.waitMs,
    details: {
      metaRateLimitRetry: {
        method: retry.method,
        path: retry.path,
        status: retry.status,
        code: retry.code,
        subcode: retry.subcode,
        waitMs: retry.waitMs,
        attempt: retry.attempt,
        maxAttempts: retry.maxAttempts
      }
    }
  };
}

export function buildMetaUsageLog(
  usage: MetaUsageLogInput,
  timestamp = new Date().toISOString()
): ExecutionLogEntry {
  const { id: _id, ...metaUsage } = usage;
  return {
    id: usage.id,
    timestamp,
    level: usage.snapshot.maxPercentage >= 80 || usage.snapshot.retryAfterSeconds > 0 ? 'warning' : 'info',
    message: formatMetaUsageMessage(usage),
    details: {
      metaUsage
    }
  };
}

export function createMetaUsageDisplayFilter(_now = () => Date.now()): (usage: MetaUsageLogInput) => boolean {
  let showedNearLimit = false;
  let showedAtLimit = false;
  let showedRetryAfter = false;

  return (usage) => {
    const signal = readMetaUsageDisplaySignal(usage);
    if (!signal) {
      return false;
    }

    if (signal.kind === 'retry-after') {
      if (showedRetryAfter) {
        return false;
      }

      showedRetryAfter = true;
      return true;
    }

    if (signal.value >= META_USAGE_LIMIT_THRESHOLD) {
      if (showedAtLimit) {
        return false;
      }

      showedAtLimit = true;
      showedNearLimit = true;
      return true;
    }

    if (signal.value >= META_USAGE_NEAR_LIMIT_THRESHOLD) {
      if (showedNearLimit) {
        return false;
      }

      showedNearLimit = true;
      return true;
    }

    return false;
  };
}

function readMetaUsageDisplaySignal(usage: MetaUsageLogInput): MetaUsageDisplaySignal | null {
  const candidate = selectHighestUsageCandidate(usage.snapshot);
  if (!candidate) {
    if (usage.snapshot.retryAfterSeconds > 0) {
      return { kind: 'retry-after', value: usage.snapshot.retryAfterSeconds };
    }

    return null;
  }

  if (usage.snapshot.retryAfterSeconds > 0) {
    return { kind: 'retry-after', value: usage.snapshot.retryAfterSeconds };
  }

  if (candidate.value < META_USAGE_NEAR_LIMIT_THRESHOLD) {
    return null;
  }

  return { kind: 'usage', value: candidate.value };
}

function formatMetaUsageMessage(usage: MetaUsageLogInput): string {
  const candidate = selectHighestUsageCandidate(usage.snapshot);
  if (!candidate) {
    if (usage.snapshot.retryAfterSeconds > 0) {
      return `Meta 限流状态：Meta 要求等待约 ${formatNumber(usage.snapshot.retryAfterSeconds)} 秒`;
    }

    return `Meta 限流状态：暂无明确 usage 百分比`;
  }

  const parts = [
    `Meta 限流状态：${candidate.label}约 ${formatPercent(candidate.value)}`,
    formatUsageStatus(candidate.value)
  ];
  if (candidate.regainMinutes !== undefined && candidate.regainMinutes > 0) {
    parts.push(`约 ${formatNumber(candidate.regainMinutes)} 分钟后恢复`);
  }

  return parts.join('，');
}

interface UsageCandidate {
  label: string;
  value: number;
  regainMinutes?: number;
}

function selectHighestUsageCandidate(snapshot: MetaUsageSnapshot): UsageCandidate | null {
  const candidates: UsageCandidate[] = [];

  addUsageCandidate(candidates, 'App 调用', snapshot.app?.callCount);
  addUsageCandidate(candidates, 'App 耗时', snapshot.app?.totalTime);
  addUsageCandidate(candidates, 'App CPU', snapshot.app?.totalCpuTime);
  addUsageCandidate(candidates, '广告账户调用', snapshot.adAccount?.callCount);
  addUsageCandidate(candidates, '广告账户耗时', snapshot.adAccount?.totalTime);
  addUsageCandidate(candidates, '广告账户 CPU', snapshot.adAccount?.totalCpuTime);
  addUsageCandidate(candidates, '广告账户使用率', snapshot.adAccount?.accountUtilization);

  for (const usage of snapshot.businessUseCases) {
    const prefix = `Business ${usage.type}`;
    addUsageCandidate(candidates, `${prefix} 调用`, usage.callCount, usage.estimatedTimeToRegainAccessMinutes);
    addUsageCandidate(candidates, `${prefix} 耗时`, usage.totalTime, usage.estimatedTimeToRegainAccessMinutes);
    addUsageCandidate(candidates, `${prefix} CPU`, usage.totalCpuTime, usage.estimatedTimeToRegainAccessMinutes);
  }

  return candidates.sort((left, right) => right.value - left.value)[0] ?? null;
}

function addUsageCandidate(
  candidates: UsageCandidate[],
  label: string,
  value: number | undefined,
  regainMinutes?: number
): void {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return;
  }

  candidates.push({ label, value, ...(regainMinutes !== undefined ? { regainMinutes } : {}) });
}

function formatUsageStatus(value: number): string {
  if (value >= 100) {
    return '已到上限';
  }

  if (value >= 80) {
    return '接近上限';
  }

  return '当前正常';
}

function formatPercent(value: number): string {
  return `${formatNumber(value)}%`;
}

function formatDurationMinutes(waitMs: number): string {
  const minutes = Math.max(1, Math.round(waitMs / 60_000));
  return `${minutes} 分钟`;
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}
