import { describe, expect, it } from 'vitest';
import {
  buildMetaRateLimitWaitLog,
  buildMetaRateLimitRetryLog,
  buildMetaUsageLog,
  createMetaUsageDisplayFilter,
  META_RATE_LIMIT_WAIT_LOG_ID
} from './executionLogs.js';

describe('execution log helpers', () => {
  it('uses one stable id for all Meta rate-limit wait logs', () => {
    const first = buildMetaRateLimitWaitLog(
      { method: 'GET', waitMs: 15_000, waitUntil: new Date(15_000).toISOString() },
      new Date(0).toISOString()
    );
    const second = buildMetaRateLimitWaitLog(
      { method: 'POST', waitMs: 30_000, waitUntil: new Date(30_000).toISOString() },
      new Date(1_000).toISOString()
    );

    expect(first.id).toBe(META_RATE_LIMIT_WAIT_LOG_ID);
    expect(second.id).toBe(META_RATE_LIMIT_WAIT_LOG_ID);
    expect(second.message).toContain('下一次 POST 请求');
  });

  it('summarizes Meta usage for display and keeps full details for internal logs', () => {
    const snapshot = {
      maxPercentage: 92,
      retryAfterSeconds: 60,
      app: {
        callCount: 81,
        totalTime: 20,
        totalCpuTime: 12
      },
      adAccount: {
        callCount: 45,
        accountUtilization: 64
      },
      businessUseCases: [{
        type: 'ads_management',
        callCount: 92,
        totalTime: 35,
        totalCpuTime: 42,
        estimatedTimeToRegainAccessMinutes: 2
      }]
    };
    const log = buildMetaUsageLog(
      {
        id: 'meta-api-usage-1',
        method: 'POST',
        path: '/v21.0/new_adset',
        status: 200,
        snapshot
      },
      '2026-06-11T09:10:00.000Z'
    );

    expect(log).toEqual({
      id: 'meta-api-usage-1',
      timestamp: '2026-06-11T09:10:00.000Z',
      level: 'warning',
      message: 'Meta 限流状态：Business ads_management 调用约 92%，接近上限，约 2 分钟后恢复',
      details: {
        metaUsage: {
          method: 'POST',
          path: '/v21.0/new_adset',
          status: 200,
          snapshot
        }
      }
    });
  });

  it('formats Meta rate-limit retry logs with a clear wait message', () => {
    const log = buildMetaRateLimitRetryLog(
      {
        id: 'meta-rate-limit-retry-1',
        method: 'GET',
        path: '/v21.0/act_123/campaigns',
        status: 400,
        code: 17,
        subcode: 2446079,
        message: '该广告账户的调用次数过多，请稍后重试。',
        waitMs: 300_000,
        waitUntil: '2026-06-11T09:02:00.000Z',
        attempt: 1,
        maxAttempts: 3
      },
      '2026-06-11T09:00:00.000Z'
    );

    expect(log).toEqual({
      id: 'meta-rate-limit-retry-1',
      timestamp: '2026-06-11T09:00:00.000Z',
      level: 'warning',
      message: 'Meta 返回限流：该广告账户的调用次数过多，请稍后重试。；code=17；subcode=2446079。等待约 5 分钟后重试当前请求（GET /v21.0/act_123/campaigns），第 1 次重试（共 3 次）',
      waitUntil: '2026-06-11T09:02:00.000Z',
      waitMs: 300_000,
      details: {
        metaRateLimitRetry: {
          method: 'GET',
          path: '/v21.0/act_123/campaigns',
          status: 400,
          code: 17,
          subcode: 2446079,
          waitMs: 300_000,
          attempt: 1,
          maxAttempts: 3
        }
      }
    });
  });

  it('hides normal Meta usage logs from the UI display filter', () => {
    const shouldDisplay = createMetaUsageDisplayFilter(() => 0);

    expect(shouldDisplay({
      id: 'meta-api-usage-1',
      method: 'GET',
      path: '/v21.0/act_123/campaigns',
      status: 200,
      snapshot: {
        maxPercentage: 22,
        retryAfterSeconds: 0,
        businessUseCases: [{
          type: 'ads_management',
          totalTime: 22
        }]
      }
    })).toBe(false);
  });

  it('shows Meta usage once at 80 percent and once at 100 percent', () => {
    const shouldDisplay = createMetaUsageDisplayFilter(() => 0);
    const buildUsage = (callCount: number) => ({
      id: `meta-api-usage-${callCount}`,
      method: 'POST' as const,
      path: '/v21.0/new_adset',
      status: 200,
      snapshot: {
        maxPercentage: callCount,
        retryAfterSeconds: 0,
        businessUseCases: [{
          type: 'ads_management',
          callCount
        }]
      }
    });

    expect(shouldDisplay(buildUsage(82))).toBe(true);
    expect(shouldDisplay(buildUsage(84))).toBe(false);
    expect(shouldDisplay(buildUsage(93))).toBe(false);
    expect(shouldDisplay(buildUsage(94))).toBe(false);
    expect(shouldDisplay(buildUsage(100))).toBe(true);
    expect(shouldDisplay(buildUsage(100))).toBe(false);
  });
});
