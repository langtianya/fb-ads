import { describe, it, expect } from 'vitest';
import { defaultAutomationConfig } from './defaultConfig.js';
import { configForCreateAdAccount } from './createAdAccounts.js';

describe('Excel account Pages', () => {
  it('keeps another user Page separate and blocks a missing Page rather than borrowing the primary Page', () => {
    const config = defaultAutomationConfig();
    config.excelImportId = 'import';
    config.createAdApi.targetAccountId = 'act_1';
    config.createAdApi.targetPageId = 'mike-page';
    config.createAdAccounts.act_2 = { targetPageId: 'lindsey-page', targetPixelId: '', materials: [], currency: 'USD', timezone: 'UTC' };
    expect(configForCreateAdAccount(config, 'act_2').createAdApi.targetPageId).toBe('lindsey-page');
    expect(configForCreateAdAccount(config, 'act_3').createAdApi.targetPageId).toBe('');
    expect(configForCreateAdAccount(config, 'act_1').createAdApi.targetPageId).toBe('mike-page');
  });
});
