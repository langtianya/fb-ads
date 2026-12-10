import { describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import type { MetaApiExecutionServices } from './metaApiExecutor.js';
import { executeMetaApiTasks } from './metaApiExecutor.js';

function buildConfig() {
  return {
    ...defaultAutomationConfig(),
    accessToken: 'token',
    accountId: 'act_1',
    targetAccountIds: ['act_1'],
    sourceId: '100',
    sourceIdsByAccount: { act_1: '100' },
    campaignName: '系列副本 A',
    adsetName: '组副本 A',
    adName: '广告副本 A',
    copyInteractionMode: 'non-original-post',
    budgetLevel: 'adset' as const,

    initialStatus: 'PAUSED' as const,
    startTime: '2099-01-01T00:00'
  };
}

describe('executeMetaApiTasks', () => {
  it('creates preview tasks and executes non-original copies through the Meta API task executor', async () => {
    const copiedTasks: string[] = [];
    const client: MetaApiExecutionServices = {
      prepareCopy: async () => ({
        mode: 'non-original-post',
        sourceType: 'campaign',
        sourceId: '100',
        adSets: [],
        ads: []
      }),
      copyObject: async () => ({ id: 'new_campaign_1' }),
      updateCopiedObject: async () => ({ adSetBudgetSkipped: false, budgetSkipReason: '' }),
      completeLayeredCopy: async (_newObjectId, task) => {
        copiedTasks.push(task.copyInteractionMode);
        return { required: false, adsetsCreated: 0, adsCreated: 0, creativesCreated: 0 };
      },
      applyRule: async () => ({ id: 'rule_1' }),
      probeAccount: async () => ({}),
      probeSource: async () => ({}),
      listAdAccounts: async () => [],
      listSourceObjects: async () => []
    };

    const report = await executeMetaApiTasks(buildConfig(), client);

    expect(report.validationErrors).toEqual([]);
    expect(report.summary.success).toBe(1);
    expect(copiedTasks).toEqual(['non-original-post']);
  });
});
