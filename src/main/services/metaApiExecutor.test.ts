import { describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import type { AutomationConfig, PlannedTask } from '../../shared/types.js';
import { executeMetaApiTaskPlan } from './metaApiExecutor.js';
import { MetaApiError } from './metaApi/metaApiErrors.js';
import type { CreateAdApiExecutionOptions } from './metaApi/createAd/api/index.js';

describe('executeMetaApiTaskPlan', () => {
  it('stops a non-original-post task before the first POST when creative preparation fails', async () => {
    const client = {
      prepareCopy: vi.fn(async () => { throw new MetaApiError('源广告不支持非原帖复制'); }),
      copyObject: vi.fn(async () => ({ id: 'should-not-exist' })),
      updateCopiedObject: vi.fn(async () => undefined)
    };

    const report = await executeMetaApiTaskPlan([
      buildTask({ copyInteractionMode: 'non-original-post' })
    ], defaultAutomationConfig(), client);

    expect(client.copyObject).not.toHaveBeenCalled();
    expect(report.results[0]).toMatchObject({
      status: 'failed',
      newObjectId: '',
      failedStep: '素材预检查',
      errorMessage: '源广告不支持非原帖复制'
    });
    expect(report.logs.map((log) => log.message)).toContain(
      '任务 25 步骤：非原帖素材预检查（创建新帖子，不继承互动）'
    );
  });

  it('uses Chinese object level names and selected source context in task start logs', async () => {
    const config = defaultAutomationConfig();
    const client = {
      copyObject: vi.fn(async (task: PlannedTask) => ({ id: `copy-${task.index}` })),
      updateCopiedObject: vi.fn(async () => undefined)
    };

    const report = await executeMetaApiTaskPlan([
      buildTask({ index: 1, id: 'task-1', sourceType: 'campaign', sourceName: '源广告系列 A', sourceId: 'campaign_1' }),
      buildTask({ index: 2, id: 'task-2', sourceType: 'adset', sourceName: '源广告组 B', sourceId: 'adset_1' })
    ], config, client);

    expect(report.logs.map((log) => log.message)).toEqual(
      expect.arrayContaining([
        '任务 1 开始：复制广告系列 源广告系列 A（campaign_1），账户 act_123',
        '任务 2 开始：复制广告组 源广告组 B（adset_1），账户 act_123',
        '任务 1 复制方式：直接复制'
      ])
    );
    expect(report.logs.map((log) => log.message).join('\n')).not.toMatch(/复制 (campaign|adset) /);
  });

  it('describes API ad creation as using confirmed target material mappings', async () => {
    const config = { ...defaultAutomationConfig(), operationMode: 'create-ad' as const };
    const client = {
      copyObject: vi.fn(async () => ({ id: 'unused-copy' })),
      updateCopiedObject: vi.fn(async () => undefined),
      executeCreateAdApi: vi.fn(async (
        _task: PlannedTask,
        _config: AutomationConfig,
        options?: CreateAdApiExecutionOptions
      ) => {
        options?.onStageProgress?.({ stage: 'budget-preflight', status: 'started' });
        options?.onStageProgress?.({ stage: 'budget-preflight', status: 'completed' });
        for (const stage of ['campaign', 'adset', 'creative', 'ad'] as const) {
          options?.onStageProgress?.({ stage, status: 'started' });
          options?.onStageProgress?.({ stage, status: 'completed' });
        }
        return {
          id: 'new-campaign',
          creativeKind: 'image' as const,
          createdObjects: []
        };
      })
    };
    const task = buildTask({
      operationMode: 'create-ad',
      createAdContext: { type: 'api', ...config.createAdApi }
    });

    const streamedMessages: string[] = [];
    const report = await executeMetaApiTaskPlan([task], config, client, {
      onLog: (log) => streamedMessages.push(log.message)
    });

    expect(report.logs.map((log) => log.message)).toEqual(expect.arrayContaining([
      '任务 25 API 创建方式：按当前表单直接创建并使用目标账户素材（不下载或上传素材）',
      '任务 25 步骤：预算、账户和目标资产预检',
      '任务 25 步骤：创建 Campaign',
      '任务 25 Ad 创建完成'
    ]));
    expect(streamedMessages.some((message) => message.includes('图片下载'))).toBe(false);
    expect(streamedMessages.some((message) => message.includes('图片上传'))).toBe(false);
    expect(report.logs.map((log) => log.message).some((message) => message.startsWith('任务 25 复制方式：')))
      .toBe(false);
    expect(client.copyObject).not.toHaveBeenCalled();
  });

  it('reports the exact API creation stage when Campaign creation fails', async () => {
    const config = { ...defaultAutomationConfig(), operationMode: 'create-ad' as const };
    const client = {
      copyObject: vi.fn(async () => ({ id: 'unused-copy' })),
      updateCopiedObject: vi.fn(async () => undefined),
      executeCreateAdApi: vi.fn(async (
        _task: PlannedTask,
        _config: AutomationConfig,
        options?: CreateAdApiExecutionOptions
      ) => {
        options?.onStageProgress?.({ stage: 'budget-preflight', status: 'started' });
        options?.onStageProgress?.({ stage: 'budget-preflight', status: 'completed' });
        options?.onStageProgress?.({ stage: 'campaign', status: 'started' });
        throw new MetaApiError('Campaign 参数错误', 100, 400);
      })
    };
    const task = buildTask({
      operationMode: 'create-ad',
      createAdContext: { type: 'api', ...config.createAdApi }
    });

    const report = await executeMetaApiTaskPlan([task], config, client);

    expect(report.results[0]).toMatchObject({
      status: 'failed',
      failedStep: '创建 Campaign',
      completedSteps: '预算预检'
    });
    expect(report.logs.map((log) => log.message)).toContain('任务 25 步骤：创建 Campaign');
    expect(report.logs.map((log) => log.message).join('\n')).not.toContain('失败阶段：素材预检查');
  });

  it('does not expose media transfer callbacks or request secrets in mapping mode', async () => {
    const accessToken = 'SECRET_USER_TOKEN';
    const config = {
      ...defaultAutomationConfig(),
      operationMode: 'create-ad' as const,
      accessToken
    };
    const client = {
      copyObject: vi.fn(async () => ({ id: 'unused-copy' })),
      updateCopiedObject: vi.fn(async () => undefined),
      executeCreateAdApi: vi.fn(async (
        _task: PlannedTask,
        _config: AutomationConfig,
        options?: CreateAdApiExecutionOptions
      ) => {
        return {
          id: 'new-campaign',
          creativeKind: 'image' as const,
          createdObjects: []
        };
      })
    };
    const task = buildTask({
      operationMode: 'create-ad',
      createAdContext: { type: 'api', ...config.createAdApi }
    });

    const report = await executeMetaApiTaskPlan([task], config, client);
    const messages = report.logs.map((log) => log.message);
    const serializedLogs = JSON.stringify(report.logs);

    expect(messages).toEqual(expect.arrayContaining([
      '任务 25 按当前表单直接创建广告',
      '任务 25 API 直接创建单图片成功：new-campaign'
    ]));
    expect(messages.join('\n')).not.toMatch(/图片下载|图片上传|视频下载|视频上传/);
    expect(serializedLogs).not.toContain(accessToken);
    expect(serializedLogs).not.toContain('graph.facebook.com');
  });

  it('does not call the API image-transfer path for browser create-ad tasks', async () => {
    const config = { ...defaultAutomationConfig(), operationMode: 'create-ad' as const };
    const client = {
      copyObject: vi.fn(async () => ({ id: 'browser-copy' })),
      updateCopiedObject: vi.fn(async () => undefined),
      executeCreateAdApi: vi.fn()
    };
    const task = buildTask({
      operationMode: 'create-ad',
      createAdContext: { type: 'copy' }
    });

    const report = await executeMetaApiTaskPlan([task], config, client);

    expect(client.executeCreateAdApi).not.toHaveBeenCalled();
    expect(report.logs.map((log) => log.message).join('\n')).not.toMatch(/图片(?:下载|上传)/);
  });

  it('attaches selected source and copy settings to Meta API execution log details', async () => {
    const config = defaultAutomationConfig();
    const task = buildTask();
    const client = {
      copyObject: vi.fn(async () => ({ id: 'copy-25' })),
      updateCopiedObject: vi.fn(async () => undefined)
    };

    const report = await executeMetaApiTaskPlan([task], config, client);

    const startLog = report.logs.find((log) => log.message.startsWith('任务 25 开始'));
    const copyLog = report.logs.find((log) => log.message === '任务 25 步骤：复制广告系列壳子');
    expect(startLog?.details).toMatchObject({
      action: 'task-start',
      taskIndex: 25,
      accountId: 'act_123',
      sourceType: 'campaign',
      sourceName: '新互动广告系列',
      sourceId: '120240874361460708',
      copyCount: 1
    });
    expect(copyLog?.details).toMatchObject({
      action: 'copy-object',
      taskIndex: 25,
      accountId: 'act_123',
      sourceType: 'campaign',
      sourceName: '新互动广告系列',
      sourceId: '120240874361460708'
    });
  });

  it('does not apply an automatic rule when the enabled rule template is empty', async () => {
    const config = {
      ...defaultAutomationConfig(),
      createRules: true
    };
    const client = {
      copyObject: vi.fn(async () => ({ id: 'copy-25' })),
      updateCopiedObject: vi.fn(async () => undefined),
      applyRule: vi.fn(async () => ({ id: 'rule-1' }))
    };

    const report = await executeMetaApiTaskPlan([buildTask()], config, client);

    expect(report.summary).toMatchObject({ success: 1, failed: 0 });
    expect(client.applyRule).not.toHaveBeenCalled();
    expect(report.logs.map((log) => log.message)).not.toContain('任务 25 步骤：创建自动规则');
  });

  it('relays layered original-post copy progress into execution logs', async () => {
    const config = defaultAutomationConfig();
    const client = {
      copyObject: vi.fn(async () => ({ id: 'new_campaign' })),
      updateCopiedObject: vi.fn(async () => undefined),
      completeLayeredCopy: vi.fn(async (
        _newObjectId: string,
        _task: PlannedTask,
        _config: AutomationConfig,
        options?: { onProgress(message: string): void }
      ) => {
        options?.onProgress('查询源广告系列下的广告组');
        options?.onProgress('创建新广告组：源广告组 1');
        options?.onProgress('创建广告：源广告 1（原帖 creative_1）');
        return {
          required: true,
          adsetsCreated: 1,
          adsCreated: 1,
          creativesCreated: 0
        };
      })
    };
    const streamedMessages: string[] = [];

    const report = await executeMetaApiTaskPlan([buildTask()], config, client, {
      onLog: (log) => streamedMessages.push(log.message)
    });

    expect(report.logs.map((log) => log.message)).toEqual(
      expect.arrayContaining([
        '任务 25 步骤：查询源广告系列下的广告组',
        '任务 25 步骤：创建新广告组：源广告组 1',
        '任务 25 步骤：创建广告：源广告 1（原帖 creative_1）'
      ])
    );
    expect(streamedMessages).toContain('任务 25 步骤：查询源广告系列下的广告组');
  });

  it('finishes the current task and skips remaining tasks after a safe stop request', async () => {
    const config = defaultAutomationConfig();
    const tasks = [buildTask({ index: 1, id: 'task-1' }), buildTask({ index: 2, id: 'task-2' })];
    let stopRequested = false;
    const client = {
      copyObject: vi.fn(async (task: PlannedTask) => ({ id: `copy-${task.index}` })),
      updateCopiedObject: vi.fn(async () => {
        stopRequested = true;
      })
    };

    const report = await executeMetaApiTaskPlan(tasks, config, client, { shouldStop: () => stopRequested });

    expect(client.copyObject).toHaveBeenCalledTimes(1);
    expect(report.summary).toMatchObject({
      total: 2,
      success: 1,
      failed: 0,
      skipped: 1
    });
    expect(report.results[0]).toMatchObject({
      taskId: 'task-1',
      status: 'success',
      newObjectId: 'copy-1'
    });
    expect(report.results[1]).toMatchObject({
      taskId: 'task-2',
      status: 'skipped',
      newObjectId: '',
      completedSteps: '',
      failedStep: '未开始',
      errorMessage: '用户安全停止，未开始',
      suggestedAction: '用户已安全停止，本任务未开始。需要继续时只重新执行这些跳过的任务。'
    });
    expect(report.logs.map((log) => log.message)).toContain('已安全停止，剩余 1 条任务未开始');
    expect(report.logs.at(-1)?.message).toBe('执行完成：成功 1，失败 0，跳过 1');
  });

  it('does not copy any task when safe stop was requested before the first task starts', async () => {
    const config = defaultAutomationConfig();
    const tasks = [buildTask({ index: 1, id: 'task-1' }), buildTask({ index: 2, id: 'task-2' })];
    const client = {
      copyObject: vi.fn(),
      updateCopiedObject: vi.fn()
    };

    const report = await executeMetaApiTaskPlan(tasks, config, client, { shouldStop: () => true });

    expect(client.copyObject).not.toHaveBeenCalled();
    expect(report.summary).toMatchObject({
      total: 2,
      success: 0,
      failed: 0,
      skipped: 2
    });
    expect(report.results).toHaveLength(2);
    expect(report.results.every((result) => result.status === 'skipped')).toBe(true);
    expect(report.logs.map((log) => log.message)).toContain('已安全停止，剩余 2 条任务未开始');
    expect(report.logs.at(-1)?.message).toBe('执行完成：成功 0，失败 0，跳过 2');
  });

  it('reports a partially completed task when rule creation fails after the ad is created', async () => {
    const config = withRulesEnabled(defaultAutomationConfig());
    const task = buildTask();
    const client = {
      copyObject: vi.fn().mockResolvedValue({ id: '120247418452330708' }),
      updateCopiedObject: vi.fn().mockResolvedValue(undefined),
      completeLayeredCopy: vi.fn().mockResolvedValue({
        required: true,
        adsetsCreated: 1,
        adsCreated: 1,
        creativesCreated: 0
      }),
      applyRule: vi.fn().mockRejectedValue(
        new MetaApiError('(#100) Unrecognized filter field entity_ids.；code=100；trace=AcnzlS25LDN8v4Zk35C37-6', 100, 400)
      )
    };

    const report = await executeMetaApiTaskPlan([task], config, client);

    expect(report.summary).toMatchObject({
      success: 0,
      failed: 1,
      partialSuccess: 1
    });
    expect(report.results[0]).toMatchObject({
      status: 'failed',
      newObjectId: '120247418452330708',
      completedSteps: '复制、投放配置、广告组/广告',
      failedStep: '自动规则',
      suggestedAction: expect.stringContaining('自动规则未创建')
    });
    expect(report.logs.map((log) => log.message)).toContain(
      '任务 25 部分完成：新对象 120247418452330708 已创建；失败阶段：自动规则；建议：自动规则未创建，广告本身已在 Meta 创建。请先升级到已修正规则字段的版本，或在 Meta 广告管理器手动为该新对象补规则；不要直接重复复制同一任务，避免生成重复广告。'
    );
    expect(report.logs.at(-1)?.message).toBe(
      '执行完成：成功 0，失败 1，跳过 0；其中 1 条已创建新对象但后续失败，请查看结果明细补处理，避免直接重复复制'
    );
  });

  it('logs when ad set budget is skipped because the parent campaign has a budget', async () => {
    const config = defaultAutomationConfig();
    const task = buildTask({
      sourceType: 'adset',
      sourceName: '源广告组',
      sourceId: '120237804049340436'
    });
    const client = {
      copyObject: vi.fn().mockResolvedValue({ id: '120244903946880436' }),
      updateCopiedObject: vi.fn().mockResolvedValue({
        adSetBudgetSkipped: true,
        budgetSkipReason: '父级广告系列已设置预算，广告组不能同时设置预算'
      }),
      completeLayeredCopy: vi.fn().mockResolvedValue({
        required: true,
        adsetsCreated: 0,
        adsCreated: 1,
        creativesCreated: 0
      })
    };

    const report = await executeMetaApiTaskPlan([task], config, client);

    expect(report.summary).toMatchObject({
      success: 1,
      failed: 0
    });
    expect(report.logs.map((log) => log.message)).toContain(
      '任务 25 已更新地区、排期与状态；父级广告系列已设置预算，已跳过广告组预算'
    );
    expect(report.logs.map((log) => log.message)).not.toContain(
      '任务 25 已更新预算、地区、排期与状态'
    );
  });
});

function withRulesEnabled(config: AutomationConfig): AutomationConfig {
  return {
    ...config,
    createRules: true,
    ruleTemplate: {
      ...config.ruleTemplate,
      name: '暂停高花费广告',
      applyLevel: 'campaign',
      enabled: true,
      conditionsJson: JSON.stringify({
        evaluation_type: 'SCHEDULE',
        filters: [
          { field: '{{source_type}}.id', operator: 'IN', value: ['{{object_id}}'] },
          { field: 'entity_type', operator: 'EQUAL', value: '{{level}}' },
          { field: 'spent', operator: 'GREATER_THAN', value: 20 }
        ]
      }),
      actionJson: JSON.stringify({ execution_type: 'PAUSE' })
    }
  };
}

function buildTask(overrides: Partial<PlannedTask> = {}): PlannedTask {
  return {
    id: 'task-25',
    index: 25,
    operationMode: 'copy',
    createAdContext: { type: 'copy' },
    sourceType: 'campaign',
    sourceName: '新互动广告系列',
    sourceId: '120240874361460708',
    campaignName: '系列副本 A',
    adsetName: '组副本 A',
    adName: '广告副本 A',
    accountId: 'act_123',
    pageId: 'page_123',
    budgetLevel: 'adset',
    keepSocialProof: true,
    deepCopy: false,
    budget: 1,
    currency: 'USD',
    country: 'US',
    scheduledStartTime: '2026-06-09T18:00:00',
    timezone: 'America/Los_Angeles',
    initialStatus: 'PAUSED',
    ruleTemplateId: 'campaign_pause_today_spend_20',
    status: 'pending',
    ...overrides
  };
}
