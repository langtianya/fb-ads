import type { MetaRequest } from './metaApi/metaApiContracts.js';

export interface MetaRateLimiter {
  waitForSlot(method: MetaRequest['method']): Promise<void>;
  observeResponse(headers: Headers, accountId: string): void;
}

export interface MetaRateLimitWaitEvent {
  method: MetaRequest['method'];
  waitMs: number;
  waitUntil: string;
}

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

export interface MetaRateLimiterOptions {
  scoreLimit?: number;
  windowMs?: number;
  getScore?: number;
  postScore?: number;
  minimumIntervalMs?: number;
  minimumGetIntervalMs?: number;
  minimumPostIntervalMs?: number;
  usageSlowdownThreshold?: number;
  usagePauseThreshold?: number;
  usageSlowdownMs?: number;
  usagePauseMs?: number;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
  onWait?: (event: MetaRateLimitWaitEvent) => void | Promise<void>;
}

const DEFAULT_SCORE_LIMIT = 60;
const DEFAULT_SCORE_WINDOW_MS = 5 * 60 * 1000;
const DEFAULT_GET_SCORE = 1;
const DEFAULT_POST_SCORE = 3;
const DEFAULT_MINIMUM_INTERVAL_MS = 1_000;
const DEFAULT_USAGE_SLOWDOWN_THRESHOLD = 80;
const DEFAULT_USAGE_PAUSE_THRESHOLD = 100;
const DEFAULT_USAGE_SLOWDOWN_MS = 10_000;
const DEFAULT_USAGE_PAUSE_MS = 60_000;

export function createMetaRateLimiter(options: MetaRateLimiterOptions = {}): MetaRateLimiter {
  return new AdaptiveMetaRateLimiter(options);
}

export function readMetaUsageSnapshot(headers: Headers, accountId: string): MetaUsageSnapshot | null {
  const app = readMetaUsageValues(safeParseJsonHeader(headers.get('x-app-usage')));
  const adAccount = readMetaAdAccountUsageValues(safeParseJsonHeader(headers.get('x-ad-account-usage')));
  const businessUseCases = readBusinessUsageEntries(headers.get('x-business-use-case-usage') ?? '', accountId)
    .map(readMetaBusinessUseCaseUsageValues)
    .filter((usage): usage is MetaBusinessUseCaseUsageValues => usage !== null);
  const retryAfterSeconds = readRetryAfterSeconds(headers);
  const percentages = [
    ...readMetaUsagePercentages(app),
    ...readMetaUsagePercentages(adAccount),
    ...businessUseCases.flatMap(readMetaUsagePercentages)
  ];
  const maxPercentage = Math.max(0, ...percentages);

  if (!app && !adAccount && businessUseCases.length === 0 && retryAfterSeconds === 0) {
    return null;
  }

  return {
    maxPercentage,
    retryAfterSeconds,
    businessUseCases,
    ...(app ? { app } : {}),
    ...(adAccount ? { adAccount } : {})
  };
}

class AdaptiveMetaRateLimiter implements MetaRateLimiter {
  private readonly scoreLimit: number | undefined;
  private readonly windowMs: number | undefined;
  private readonly getScore: number;
  private readonly postScore: number;
  private readonly minimumGetIntervalMs: number;
  private readonly minimumPostIntervalMs: number;
  private readonly usageSlowdownThreshold: number;
  private readonly usagePauseThreshold: number;
  private readonly usageSlowdownMs: number;
  private readonly usagePauseMs: number;
  private readonly now: () => number;
  private readonly wait: (ms: number) => Promise<void>;
  private readonly onWait: ((event: MetaRateLimitWaitEvent) => void | Promise<void>) | undefined;
  private nextAvailableAt = 0;

  constructor(options: MetaRateLimiterOptions) {
    const useScorePacing =
      options.scoreLimit !== undefined ||
      options.windowMs !== undefined ||
      options.getScore !== undefined ||
      options.postScore !== undefined;
    this.scoreLimit = useScorePacing ? options.scoreLimit ?? DEFAULT_SCORE_LIMIT : undefined;
    this.windowMs = useScorePacing ? options.windowMs ?? DEFAULT_SCORE_WINDOW_MS : undefined;
    this.getScore = options.getScore ?? DEFAULT_GET_SCORE;
    this.postScore = options.postScore ?? DEFAULT_POST_SCORE;
    this.minimumGetIntervalMs =
      options.minimumGetIntervalMs ?? options.minimumIntervalMs ?? DEFAULT_MINIMUM_INTERVAL_MS;
    this.minimumPostIntervalMs =
      options.minimumPostIntervalMs ?? options.minimumIntervalMs ?? DEFAULT_MINIMUM_INTERVAL_MS;
    this.usageSlowdownThreshold = options.usageSlowdownThreshold ?? DEFAULT_USAGE_SLOWDOWN_THRESHOLD;
    this.usagePauseThreshold = options.usagePauseThreshold ?? DEFAULT_USAGE_PAUSE_THRESHOLD;
    this.usageSlowdownMs = options.usageSlowdownMs ?? DEFAULT_USAGE_SLOWDOWN_MS;
    this.usagePauseMs = options.usagePauseMs ?? DEFAULT_USAGE_PAUSE_MS;
    this.now = options.now ?? Date.now;
    this.wait = options.wait ?? defaultWait;
    this.onWait = options.onWait;
  }

  async waitForSlot(method: MetaRequest['method']): Promise<void> {
    const waitMs = Math.max(0, this.nextAvailableAt - this.now());
    if (waitMs > 0) {
      await this.notifyWait({
        method,
        waitMs,
        waitUntil: new Date(this.nextAvailableAt).toISOString()
      });
      await this.wait(waitMs);
    }

    const spacingMs = this.readRequestSpacingMs(method);
    const currentTime = Math.max(this.now(), this.nextAvailableAt);
    this.nextAvailableAt = currentTime + spacingMs;
  }

  observeResponse(headers: Headers, accountId: string): void {
    const waitMs = Math.max(
      readRetryAfterMs(headers),
      readBusinessUsageRegainAccessMs(headers, accountId),
      readUsagePressureWaitMs(headers, accountId, {
        slowdownThreshold: this.usageSlowdownThreshold,
        pauseThreshold: this.usagePauseThreshold,
        slowdownMs: this.usageSlowdownMs,
        pauseMs: this.usagePauseMs
      })
    );

    if (waitMs > 0) {
      this.nextAvailableAt = Math.max(this.nextAvailableAt, this.now() + waitMs);
    }
  }

  private readRequestSpacingMs(method: MetaRequest['method']): number {
    const minimumSpacingMs = method === 'GET' ? this.minimumGetIntervalMs : this.minimumPostIntervalMs;
    const scoreSpacingMs = this.readScoreSpacingMs(method);
    return Math.max(0, Math.ceil(Math.max(minimumSpacingMs, scoreSpacingMs)));
  }

  private readScoreSpacingMs(method: MetaRequest['method']): number {
    if (!this.scoreLimit || !this.windowMs || this.scoreLimit <= 0 || this.windowMs <= 0) {
      return 0;
    }

    const score = method === 'GET' ? this.getScore : this.postScore;
    return (score / this.scoreLimit) * this.windowMs;
  }

  private async notifyWait(event: MetaRateLimitWaitEvent): Promise<void> {
    try {
      await this.onWait?.(event);
    } catch {
      // 界面等待通知不能阻塞真实的 Meta API 请求流程。
    }
  }
}

function defaultWait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readRetryAfterMs(headers: Headers): number {
  return readRetryAfterSeconds(headers) * 1000;
}

function readRetryAfterSeconds(headers: Headers): number {
  const retryAfter = headers.get('retry-after');
  if (!retryAfter) {
    return 0;
  }

  const seconds = Number(retryAfter);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

function readBusinessUsageRegainAccessMs(headers: Headers, accountId: string): number {
  const rawUsage = headers.get('x-business-use-case-usage');
  if (!rawUsage) {
    return 0;
  }

  const entries = readBusinessUsageEntries(rawUsage, accountId);
  const regainMinutes = entries.reduce((max, entry) => {
    const minutes = readNumericField(entry, 'estimated_time_to_regain_access');
    return Math.max(max, minutes);
  }, 0);

  return regainMinutes > 0 ? regainMinutes * 60 * 1000 : 0;
}

interface UsagePressureOptions {
  slowdownThreshold: number;
  pauseThreshold: number;
  slowdownMs: number;
  pauseMs: number;
}

function readUsagePressureWaitMs(headers: Headers, accountId: string, options: UsagePressureOptions): number {
  const percentages = [
    ...readBusinessUsagePercentages(headers.get('x-business-use-case-usage'), accountId),
    ...readNestedUsagePercentages(headers.get('x-app-usage'), ['call_count', 'total_time', 'total_cputime']),
    ...readNestedUsagePercentages(headers.get('x-ad-account-usage'), [
      'acc_id_util_pct',
      'call_count',
      'total_time',
      'total_cputime'
    ])
  ];
  const maxUsage = Math.max(0, ...percentages);

  if (maxUsage >= options.pauseThreshold) {
    return options.pauseMs;
  }

  if (maxUsage >= options.slowdownThreshold) {
    const thresholdRange = Math.max(1, options.pauseThreshold - options.slowdownThreshold);
    const waitRange = Math.max(0, options.pauseMs - options.slowdownMs);
    const pressureRatio = Math.min(1, Math.max(0, (maxUsage - options.slowdownThreshold) / thresholdRange));
    return Math.ceil(options.slowdownMs + pressureRatio * waitRange);
  }

  return 0;
}

function readBusinessUsageEntries(rawUsage: string, accountId: string): Array<Record<string, unknown>> {
  const parsed = safeParseJson(rawUsage);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return [];
  }

  const normalizedAccountId = accountId.replace(/^act_/, '');
  const usageByKey = parsed as Record<string, unknown>;
  const matched = usageByKey[accountId] ?? usageByKey[normalizedAccountId];
  if (Array.isArray(matched)) {
    return matched.filter(isUsageEntry);
  }

  return Object.values(usageByKey)
    .flatMap((value) => (Array.isArray(value) ? value : []))
    .filter(isUsageEntry);
}

function readBusinessUsagePercentages(rawUsage: string | null, accountId: string): number[] {
  if (!rawUsage) {
    return [];
  }

  return readBusinessUsageEntries(rawUsage, accountId).flatMap((entry) =>
    readUsagePercentagesFromEntry(entry, ['call_count', 'total_time', 'total_cputime'])
  );
}

function readNestedUsagePercentages(rawUsage: string | null, fields: string[]): number[] {
  const parsed = rawUsage ? safeParseJson(rawUsage) : null;
  return readUsagePercentagesFromUnknown(parsed, fields);
}

function readUsagePercentagesFromUnknown(value: unknown, fields: string[]): number[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => readUsagePercentagesFromUnknown(item, fields));
  }

  if (!isUsageEntry(value)) {
    return [];
  }

  return [
    ...readUsagePercentagesFromEntry(value, fields),
    ...Object.values(value).flatMap((item) => readUsagePercentagesFromUnknown(item, fields))
  ];
}

function readUsagePercentagesFromEntry(entry: Record<string, unknown>, fields: string[]): number[] {
  return fields
    .map((field) => readNumericField(entry, field))
    .filter((value) => value > 0 && Number.isFinite(value));
}

function safeParseJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function safeParseJsonHeader(value: string | null): unknown {
  return value ? safeParseJson(value) : null;
}

function readMetaUsageValues(value: unknown): MetaUsageValues | undefined {
  if (!isUsageEntry(value)) {
    return undefined;
  }

  const usage: MetaUsageValues = {};
  copyOptionalNumericField(value, usage, 'call_count', 'callCount');
  copyOptionalNumericField(value, usage, 'total_time', 'totalTime');
  copyOptionalNumericField(value, usage, 'total_cputime', 'totalCpuTime');
  return Object.keys(usage).length > 0 ? usage : undefined;
}

function readMetaAdAccountUsageValues(value: unknown): MetaAdAccountUsageValues | undefined {
  if (!isUsageEntry(value)) {
    return undefined;
  }

  const usage: MetaAdAccountUsageValues = {};
  copyOptionalNumericField(value, usage, 'call_count', 'callCount');
  copyOptionalNumericField(value, usage, 'total_time', 'totalTime');
  copyOptionalNumericField(value, usage, 'total_cputime', 'totalCpuTime');
  copyOptionalNumericField(value, usage, 'acc_id_util_pct', 'accountUtilization');
  return Object.keys(usage).length > 0 ? usage : undefined;
}

function readMetaBusinessUseCaseUsageValues(value: Record<string, unknown>): MetaBusinessUseCaseUsageValues | null {
  const usage: Omit<MetaBusinessUseCaseUsageValues, 'type'> = {};
  copyOptionalNumericField(value, usage, 'call_count', 'callCount');
  copyOptionalNumericField(value, usage, 'total_time', 'totalTime');
  copyOptionalNumericField(value, usage, 'total_cputime', 'totalCpuTime');
  copyOptionalNumericField(
    value,
    usage,
    'estimated_time_to_regain_access',
    'estimatedTimeToRegainAccessMinutes'
  );

  if (Object.keys(usage).length === 0) {
    return null;
  }

  return {
    type: typeof value.type === 'string' && value.type.trim() ? value.type.trim() : 'unknown',
    ...usage
  };
}

function readMetaUsagePercentages(value: MetaUsageValues | MetaAdAccountUsageValues | MetaBusinessUseCaseUsageValues | undefined): number[] {
  if (!value) {
    return [];
  }

  const adAccountValue = value as MetaAdAccountUsageValues;
  return [
    value.callCount,
    value.totalTime,
    value.totalCpuTime,
    adAccountValue.accountUtilization
  ].filter((item): item is number => typeof item === 'number' && Number.isFinite(item) && item > 0);
}

function isUsageEntry(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNumericField(entry: Record<string, unknown>, field: string): number {
  const value = entry[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function readOptionalNumericField(entry: Record<string, unknown>, field: string): number | undefined {
  const value = entry[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function copyOptionalNumericField<T extends object>(
  source: Record<string, unknown>,
  target: T,
  sourceField: string,
  targetField: keyof T
): void {
  const value = readOptionalNumericField(source, sourceField);
  if (value !== undefined) {
    (target as Record<string, number>)[String(targetField)] = value;
  }
}
