import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../../../shared/defaultConfig.js';
import type { MetaGraphGatewayLike } from '../metaGraphGateway.js';
import { MetaAssetService } from './metaAssetService.js';

describe('create ad Page permission validation', () => {
  it('reports each configured account whose target Page lacks ADVERTISE permission', async () => {
    const gateway = {
      listAll: async () => [
        { id: 'page_ok', name: 'OK', tasks: ['ADVERTISE'] },
        { id: 'page_no', name: 'No access', tasks: ['ANALYZE'] }
      ]
    } as unknown as MetaGraphGatewayLike;
    const config = defaultAutomationConfig();
    config.operationMode = 'create-ad';
    config.targetAccountIds = ['act_1', 'act_2'];
    config.createAdApi.targetAccountId = 'act_1';
    config.createAdApi.targetPageId = 'page_ok';
    config.createAdAccounts.act_2 = {
      currency: 'USD', timezone: 'Asia/Shanghai', targetPageId: 'page_no', targetPixelId: '', materials: []
    };

    await expect(new MetaAssetService(gateway).validateCreateAdPagePermissions(config)).resolves.toEqual([{
      accountId: 'act_2', pageId: 'page_no',
      message: 'act_2：当前授权主体没有 Page page_no 的 ADVERTISE 任务权限'
    }]);
  });
});
