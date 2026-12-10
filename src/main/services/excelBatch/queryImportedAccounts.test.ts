import { describe, it, expect, vi } from 'vitest';
import { queryImportedAccounts } from './queryImportedAccounts.js';
import { defaultAutomationConfig } from '../../../shared/defaultConfig.js';
import type { AuthorizationProfiles } from '../authorizationProfiles.js';
import type { MetaApiRuntime } from '../metaApiRuntime.js';

describe('imported account queries', () => {
  it('queries users serially with separate credentials and resolves identical Page names separately', async () => {
    const calls: string[] = [];
    const profiles = { forUser: async (config: object, user: string) => ({ ...config, accessToken: user }) } as AuthorizationProfiles;
    const assets = {
      listAdAccounts: vi.fn(async (config) => { calls.push(`accounts:${config.accessToken}`); return [{ id: `act_${config.accessToken}`, name: config.accessToken }]; }),
      listPages: vi.fn(async (config) => { calls.push(`pages:${config.accessToken}`); return [{ id: `page_${config.accessToken}`, name: 'Page', tasks: ['ADVERTISE'] }]; })
    } as unknown as MetaApiRuntime['assets'];
    const rows = ['Mike', 'Lindsey'].map(user => ({ rowId: user, accountId: `act_${user}`, userName: user,
      accountName: user, pageName: 'Page', pageId: '', sheetName: 'Data', rowNumber: 1, status: '', remark: '', issue: '' }));
    const result = await queryImportedAccounts(rows, defaultAutomationConfig(), profiles, assets);
    expect(calls).toEqual(['accounts:Mike', 'pages:Mike', 'accounts:Lindsey', 'pages:Lindsey']);
    expect(result.rows.map(row => row.pageId)).toEqual(['page_Mike', 'page_Lindsey']);
    expect(result.pagePermissionIssues).toEqual([]);
    expect(rows[0]!.pageId).toBe('');
  });
});
