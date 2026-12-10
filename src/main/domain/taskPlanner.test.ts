import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from './validation.js';
import { createTaskPreview } from './taskPlanner.js';
import { buildMetaCreateAdSetRequest, buildMetaPostCopyUpdateRequest, buildMetaCopyRequest } from '../services/metaApi/copy/metaCopyRequests.js';

function buildCopyConfig(overrides: Record<string, unknown> = {}) {
  return Object.assign(
    defaultAutomationConfig(),
    {
      campaignName: '复制广告系列',
      adsetName: '复制广告组',
      adName: '复制广告',
      budgetLevel: 'adset',
      timezone: 'America/Los_Angeles'
    },
    overrides
  );
}

describe('createTaskPreview', () => {
  it('uses the configured start time for every campaign and adset API request', () => {
    const config = buildCopyConfig({
      accountId: 'act_1', sourceId: 'source', accessToken: 'token', copyCount: 3,
      initialStatus: 'PAUSED', startTime: '2099-06-09T23:59', timezone: 'Asia/Shanghai'
    });
    const preview = createTaskPreview(config);
    expect(preview.validationErrors).toEqual([]);
    expect(preview.tasks.map((task) => task.scheduledStartTime)).toEqual([
      '2099-06-09T15:59:00.000Z', '2099-06-09T15:59:00.000Z', '2099-06-09T15:59:00.000Z'
    ]);
    for (const task of preview.tasks) {
      expect(buildMetaCreateAdSetRequest({}, 'campaign', task, config).payload.start_time).toBe(task.scheduledStartTime);
      const adsetTask = { ...task, sourceType: 'adset' as const };
      expect(buildMetaCopyRequest(adsetTask, config).payload.start_time).toBe(task.scheduledStartTime);
      expect(buildMetaPostCopyUpdateRequest('adset', adsetTask, config).payload.start_time).toBe(task.scheduledStartTime);
    }
    expect(createTaskPreview({ ...config, timezone: 'invalid-zone' }).validationErrors[0]?.field).toBe('startTime');
    expect(createTaskPreview({ ...config, timezone: 'America/Los_Angeles', startTime: '2026-11-01T01:36' }).validationErrors[0]?.message).toContain('歧义');
  });
  it('creates one pending task per requested copy', () => {
    const preview = createTaskPreview(buildCopyConfig({
      copyCount: 2,
      sourceType: 'campaign',
      sourceId: '120000000000000',
      accountId: 'act_123',
      pageId: 'page_123',
      accessToken: 'token',
      startTime: '2099-06-09T00:05'
    }));

    expect(preview.validationErrors).toEqual([]);
    expect(preview.summary.total).toBe(2);
    expect(preview.tasks).toMatchObject([
      {
        id: 'task-1',
        index: 1,
        status: 'pending',
        sourceType: 'campaign',
        sourceId: '120000000000000',
        scheduledStartTime: '2099-06-09T07:05:00.000Z'
      },
      {
        id: 'task-2',
        index: 2,
        status: 'pending',
        sourceType: 'campaign',
        sourceId: '120000000000000',
        scheduledStartTime: '2099-06-09T07:05:00.000Z'
      }
    ]);
  });

  it('copies the configured campaign, ad set, and ad names into each planned task', () => {
    const preview = createTaskPreview(buildCopyConfig({
      copyCount: 1,
      sourceType: 'campaign',
      sourceId: '120000000000000',
      accountId: 'act_123',
      accessToken: 'token',
      campaignName: '新的广告系列名称',
      adsetName: '新的广告组名称',
      adName: '新的广告名称',
      startTime: '2099-06-09T00:05'
    }));

    expect(preview.validationErrors).toEqual([]);
    expect(preview.tasks[0]).toMatchObject({
      campaignName: '新的广告系列名称',
      adsetName: '新的广告组名称',
      adName: '新的广告名称'
    });
  });

  it('omits the rule template id when the automatic rule template is completely empty', () => {
    const preview = createTaskPreview(buildCopyConfig({
      copyCount: 1,
      sourceType: 'campaign',
      sourceId: '120000000000000',
      accountId: 'act_123',
      pageId: 'page_123',
      accessToken: 'token',
      createRules: true,
      startTime: '2099-06-09T00:05'
    }));

    expect(preview.validationErrors).toEqual([]);
    expect(preview.tasks[0]?.ruleTemplateId).toBe('');
  });

  it('keeps the deprecated deep copy switch disabled when planning tasks', () => {
    const preview = createTaskPreview(buildCopyConfig({
      copyCount: 1,
      deepCopy: true,
      accountId: 'act_123',
      sourceId: '120000000000000',
      accessToken: 'token',
      startTime: '2099-06-09T00:05'
    }));

    expect(preview.validationErrors).toEqual([]);
    expect(preview.tasks[0].copyInteractionMode).toBe('original-post');
    expect(preview.tasks[0].enableAdvancedCreativeEnhancements).toBe(false);
    expect(preview.tasks[0].enableRequiredCreativeEnhancements).toBe(false);
    expect(preview.tasks[0].deepCopy).toBe(false);
  });

  it('does not create tasks when an ad set copy selects campaign budget', () => {
    const preview = createTaskPreview(buildCopyConfig({
      sourceType: 'adset',
      budgetLevel: 'campaign',
      accountId: 'act_123',
      sourceId: 'adset_123',
      accessToken: 'token',
      startTime: '2099-06-09T00:05'
    }));

    expect(preview.tasks).toEqual([]);
    expect(preview.summary.total).toBe(0);
    expect(preview.validationErrors).toContainEqual({
      field: 'budgetLevel',
      message: '复制广告组不支持广告系列预算，请改用广告组预算'
    });
  });

  it('creates tasks for each selected ad account without requiring manual account typing', () => {
    const preview = createTaskPreview(buildCopyConfig({
      copyCount: 2,
      accountId: '',
      targetAccountIds: ['act_2412381709164943', 'act_821002654014861'],
      sourceType: 'campaign',
      sourceId: '',
      sourceIdsByAccount: {
        act_2412381709164943: '120_f1_campaign',
        act_821002654014861: '120_f2_campaign'
      },
      sourceNamesByAccount: {
        act_2412381709164943: '新互动广告系列 F1',
        act_821002654014861: '新互动广告系列 F2'
      },
      pageId: 'page_123',
      accessToken: 'token',
      startTime: '2099-06-09T00:05'
    }));

    expect(preview.validationErrors).toEqual([]);
    expect(preview.summary.total).toBe(4);
    expect(preview.tasks.map((task) => `${task.index}:${task.accountId}`)).toEqual([
      '1:act_2412381709164943',
      '2:act_2412381709164943',
      '3:act_821002654014861',
      '4:act_821002654014861'
    ]);
    expect(preview.tasks.map((task) => `${task.accountId}:${task.sourceId}`)).toEqual([
      'act_2412381709164943:120_f1_campaign',
      'act_2412381709164943:120_f1_campaign',
      'act_821002654014861:120_f2_campaign',
      'act_821002654014861:120_f2_campaign'
    ]);
    expect(preview.tasks.map((task) => `${task.accountId}:${task.sourceName}`)).toEqual([
      'act_2412381709164943:新互动广告系列 F1',
      'act_2412381709164943:新互动广告系列 F1',
      'act_821002654014861:新互动广告系列 F2',
      'act_821002654014861:新互动广告系列 F2'
    ]);
  });

  it.each(['PAUSED', 'ACTIVE'] as const)('plans a direct API creation with %s status and no source', initialStatus => {
    const config = buildCopyConfig({
      operationMode: 'create-ad', initialStatus, accessToken: 'token',
      startTime: '2099-06-09T00:05', createAdSalesRegion: ['US'], createAdSalesWebsiteUrl: 'https://example.com',
      createAdApi: { targetAccountId: 'act_target', targetPageId: '222', targetPixelId: '333',
        format: 'single', materials: [{ id: 'target_hash', kind: 'image' }] }
    });
    const preview = createTaskPreview(config);
    expect(preview.validationErrors).toEqual([]);
    expect(preview.tasks).toHaveLength(1);
    expect(preview.tasks[0]).toMatchObject({
      sourceId: '', accountId: 'act_target', pageId: '222', initialStatus,
      scheduledStartTime: '2099-06-09T07:05:00.000Z',
      createAdContext: { type: 'api', format: 'single', materials: [{ id: 'target_hash', kind: 'image' }] }
    });
    config.createAdApi.materials[0]!.id = 'changed-after-preview';
    expect(preview.tasks[0]!.createAdContext).toMatchObject({ materials: [{ id: 'target_hash' }] });
  });
});
