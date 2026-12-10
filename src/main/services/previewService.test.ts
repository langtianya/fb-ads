import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../domain/validation.js';
import { createMetaAwareTaskPreview } from './previewService.js';

describe('createMetaAwareTaskPreview', () => {
  it('plans active and paused copies without querying page delivery counts', async () => {
    for (const initialStatus of ['ACTIVE', 'PAUSED'] as const) {
      const preview = await createMetaAwareTaskPreview({
        ...defaultAutomationConfig(), accountId: 'act_1', sourceId: 'campaign_1',
        campaignName: '系列副本 A', adsetName: '组副本 A', adName: '广告副本 A',
        accessToken: 'token', budgetLevel: 'adset', initialStatus, startTime: '2099-06-09T00:05'
      }, {});
      expect(preview.validationErrors).toEqual([]);
      expect(preview.tasks).toHaveLength(1);
    }
  });

  it('resolves inherited source status to the source configured delivery status', async () => {
    const probedSourceIds: string[] = [];
    const preview = await createMetaAwareTaskPreview(
      {
        ...defaultAutomationConfig(),
        accountId: 'act_1',
        targetAccountIds: ['act_1'],
        sourceId: 'campaign_1',
        sourceIdsByAccount: { act_1: 'campaign_1' },
        campaignName: '系列副本 A',
        adsetName: '组副本 A',
        adName: '广告副本 A',
        accessToken: 'token',
        budgetLevel: 'adset',
        initialStatus: 'INHERITED_FROM_SOURCE',
        startTime: '2099-06-09T00:05'
      },
      {
        probeSource: async (config) => {
          probedSourceIds.push(config.sourceId);
          return {
            id: config.sourceId,
            configured_status: 'ACTIVE',
            status: 'PAUSED',
            effective_status: 'PAUSED'
          };
        }
      }
    );

    expect(probedSourceIds).toEqual(['campaign_1']);
    expect(preview.validationErrors).toEqual([]);
    expect(preview.tasks[0]?.initialStatus).toBe('ACTIVE');
  });
});
