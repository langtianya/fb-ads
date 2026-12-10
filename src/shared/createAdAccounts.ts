import type { AutomationConfig } from './types.js';

export function createAdAccountIds(config: AutomationConfig): string[] {
  return [...new Set((config.targetAccountIds.length
    ? config.targetAccountIds : [config.createAdApi.targetAccountId]).map(id => id.trim()).filter(Boolean))];
}

export function configForCreateAdAccount(config: AutomationConfig, accountId: string): AutomationConfig {
  if (accountId === config.createAdApi.targetAccountId) return config;
  const account = config.createAdAccounts[accountId];
  return {
    ...config,
    accountId,
    currency: account?.currency ?? '',
    timezone: account?.timezone ?? '',
    pageId: config.excelImportId ? account?.targetPageId ?? '' : config.createAdApi.targetPageId,
    createAdApi: {
      ...config.createAdApi,
      targetAccountId: accountId,
      targetPageId: config.excelImportId ? account?.targetPageId ?? '' : config.createAdApi.targetPageId,
      targetPixelId: account?.targetPixelId ?? '',
      materials: account?.materials ?? []
    }
  };
}
