import { describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import { MetaApiError } from './metaApi/metaApiErrors.js';
import { runMetaPreflight } from './metaPreflight.js';

describe('runMetaPreflight', () => {
  it('checks account and source access without creating or copying anything', async () => {
    const calls: string[] = [];
    const config = {
      ...defaultAutomationConfig(), budgetLevel: 'adset' as const,
      accessToken: 'token',
      accountId: 'act_123456789',
      sourceId: '120000000000000',
      campaignName: '系列副本 A',
      adsetName: '组副本 A',
      adName: '广告副本 A',
      executionMode: 'live' as const,
      createRules: false
    };

    const report = await runMetaPreflight(config, {
      probeAccount: async () => {
        calls.push('account');
        return {
          id: 'act_123456789',
          name: 'Main Account',
          account_status: 1,
          currency: 'USD',
          timezone_name: 'America/Los_Angeles'
        };
      },
      probeSource: async () => {
        calls.push('source');
        return {
          id: '120000000000000',
          name: 'Source Campaign',
          status: 'PAUSED',
          effective_status: 'PAUSED'
        };
      }
    });

    expect(calls).toEqual(['account', 'source']);
    expect(report.ok).toBe(true);
    expect(report.summary).toEqual({ success: 3, warning: 0, failed: 0, skipped: 1 });
    expect(report.checks.map((check) => check.id)).toEqual([
      'basic-config',
      'account-access',
      'source-access',
      'rule-template'
    ]);
    expect(report.checks[2]?.message).toBe('广告系列：Source Campaign');
  });

  it('reports an empty enabled rule template as automatic rules disabled', async () => {
    const config = {
      ...defaultAutomationConfig(), budgetLevel: 'adset' as const,
      accessToken: 'token',
      accountId: 'act_123456789',
      sourceId: '120000000000000',
      campaignName: '系列副本 A',
      adsetName: '组副本 A',
      adName: '广告副本 A',
      executionMode: 'live' as const,
      createRules: true
    };

    const report = await runMetaPreflight(config, {
      probeAccount: async () => ({
        id: 'act_123456789',
        name: 'Main Account',
        account_status: 1
      }),
      probeSource: async () => ({
        id: '120000000000000',
        name: 'Source Campaign'
      })
    });

    expect(report.ok).toBe(true);
    expect(report.checks.find((check) => check.id === 'rule-template')).toMatchObject({
      status: 'skipped',
      message: '未启用自动规则'
    });
  });

  it('stops before network checks when required live credentials are missing', async () => {
    const report = await runMetaPreflight(
      { ...defaultAutomationConfig(), budgetLevel: 'adset' as const, executionMode: 'simulation', accessToken: '' },
      {
        probeAccount: async () => {
          throw new Error('should not call account');
        },
        probeSource: async () => {
          throw new Error('should not call source');
        }
      }
    );

    expect(report.ok).toBe(false);
    expect(report.summary.failed).toBe(1);
    expect(report.checks[0]).toMatchObject({
      id: 'basic-config',
      status: 'failed'
    });
  });

  it('reports permission failures from Meta API account checks', async () => {
    const report = await runMetaPreflight(
      {
        ...defaultAutomationConfig(), budgetLevel: 'adset' as const,
        accessToken: 'token',
        accountId: 'act_123456789',
        sourceId: '120000000000000',
        campaignName: '系列副本 A',
        adsetName: '组副本 A',
        adName: '广告副本 A',
        executionMode: 'live' as const
      },
      {
        probeAccount: async () => {
          throw new MetaApiError('权限不足', 200, 403);
        },
        probeSource: async () => {
          throw new Error('should not call source');
        }
      }
    );

    expect(report.ok).toBe(false);
    expect(report.summary).toMatchObject({ success: 1, failed: 1 });
    expect(report.checks[1]).toMatchObject({
      id: 'account-access',
      status: 'failed',
      message: '权限不足'
    });
  });
});


it('checks only the target account for direct creation', async () => {
  const config = defaultAutomationConfig();
  Object.assign(config, {
    operationMode: 'create-ad', accountId: 'stale-copy-account', accessToken: 'token', createRules: false,
    startTime: '2099-01-01T00:00', campaignName: 'Campaign', adsetName: 'Ad set', adName: 'Ad',
    createAdSalesWebsiteUrl: 'https://example.com', createAdSalesRegion: ['US'],
    createAdApi: { targetAccountId: 'act_target', targetPageId: '222', targetPixelId: '333', format: 'single', materials: [{ kind: 'image', id: 'hash' }] }
  });
  const probeAccount = vi.fn(async () => ({ id: 'act_target', account_status: 1 }));
  const probeSource = vi.fn();
  const report = await runMetaPreflight(config, { probeAccount, probeSource });
  expect(probeAccount).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'act_target' }));
  expect(probeSource).not.toHaveBeenCalled();
  expect(report.checks.some(check => check.id === 'source-access')).toBe(false);
});
