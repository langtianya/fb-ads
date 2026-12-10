import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import { createTaskPreview } from './taskPlanner.js';

function config() {
  return {
    ...defaultAutomationConfig(), operationMode: 'create-ad' as const, accessToken: 'test',
    campaignName: 'Campaign', adsetName: 'Set', adName: 'Ad', startTime: '2099-01-01T12:00',
    createAdSalesWebsiteUrl: 'https://example.com', currency: 'USD', timezone: 'Asia/Shanghai',
    targetAccountIds: ['act_1', 'act_2'],
    createAdApi: { targetAccountId: 'act_1', targetPageId: '111', targetPixelId: '', format: 'single' as const,
      materials: [{ kind: 'image' as const, id: 'hash1' }] },
    createAdAccounts: { act_2: { currency: 'PHP', timezone: 'Asia/Tokyo', targetPageId: '222', targetPixelId: '',
      materials: [{ kind: 'image' as const, id: 'hash2' }] } }
  };
}

describe('multi-account creation', () => {
  it('uses the shared Page with each account assets and timezone and keeps deselected accounts out', () => {
    const input = config();
    const preview = createTaskPreview(input);
    expect(preview.validationErrors).toEqual([]);
    expect(preview.tasks).toHaveLength(2);
    expect(preview.tasks[0]).toMatchObject({ accountId: 'act_1', currency: 'USD', scheduledStartTime: '2099-01-01T04:00:00.000Z' });
    expect(preview.tasks[1]).toMatchObject({ accountId: 'act_2', pageId: '111', currency: 'PHP',
      scheduledStartTime: '2099-01-01T03:00:00.000Z', createAdContext: { targetAccountId: 'act_2', targetPageId: '111', materials: [{ id: 'hash2' }] } });
    input.targetAccountIds = ['act_1'];
    expect(createTaskPreview(input).tasks).toHaveLength(1);
  });
  it('blocks the entire batch if another account has no material', () => {
    const input = config();
    input.createAdAccounts.act_2.materials = [];
    const preview = createTaskPreview(input);
    expect(preview.tasks).toEqual([]);
    expect(preview.validationErrors.some(error => error.message.includes('act_2'))).toBe(true);
  });
  it('blocks creation after clearing the shared Page even when account records still contain Pages', () => {
    const input = config();
    input.createAdApi.targetPageId = '';
    const preview = createTaskPreview(input);
    expect(preview.tasks).toEqual([]);
    expect(preview.validationErrors.some(error => error.field === 'createAdApi')).toBe(true);
  });
});
