import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AuthorizationProfiles } from './authorizationProfiles.js';
import type { ExcelImportSession } from '../../shared/excelBatch.js';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import { toFacebookAuthorizationState } from './facebookAuthorizationStore.js';

const session = (bmId: string): ExcelImportSession => ({
  importId: 'import-1', fileName: 'x.xlsx', issues: [],
  operators: [{ id: 'operator-1', bmId, displayName: 'Mike', sheetName: 'Data', rowNumber: 2, issue: '', authorizationProfileId: '' }],
  rows: [{ rowId: 'row-1', operatorId: 'operator-1', sheetName: 'Data', rowNumber: 3, accountId: 'act_1', accountName: 'A', userName: '', pageId: '', pageName: '', status: '', remark: '', issue: '' }]
});

describe('authorization profiles', () => {
  it('persists callback identity without expiry and reloads it for Excel matching', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'fb-no-expiry-'));
    const store = new AuthorizationProfiles(dir);
    const profile = await store.add('', '');
    const state = toFacebookAuthorizationState({ success: true, status: 'connected',
      accessToken: 'test-token', facebookUserId: 'user-1', facebookUserName: 'Mike Lafleur' });
    expect(state).not.toBeNull();
    await store.save(profile.selectedId, state!, 'facebook-server');
    const restarted = new AuthorizationProfiles(dir);
    expect((await restarted.load()).selected?.displayName).toBe('Mike Lafleur');
    expect((await restarted.forUser(defaultAutomationConfig(), 'Mike Lafleur')).accessToken).toBe('test-token');
  });
  it('allows login before importing Excel and reuses the selected profile across restart', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'fb-login-'));
    const store = new AuthorizationProfiles(dir);
    const [first, second] = await Promise.all([store.ensureLoginProfile(), store.ensureLoginProfile()]);
    expect(first.selectedId).toBeTruthy();
    expect(second.selectedId).toBe(first.selectedId);
    expect(second.profiles).toHaveLength(1);
    await store.save(first.selectedId, { accessToken: 'token', accessTokenExpiresAt: '2099-01-01T00:00:00Z',
      facebookUserId: 'u1', facebookUserName: 'Mike' }, 'facebook-server');
    const restarted = await new AuthorizationProfiles(dir).ensureLoginProfile();
    expect(restarted.selectedId).toBe(first.selectedId);
    expect(restarted.selected?.facebookUserName).toBe('Mike');
  });
  it('reconciles, serializes, isolates clear, and rejects identity changes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'fb-auth-'));
    const store = new AuthorizationProfiles(dir);
    const view = await store.ensureLoginProfile();
    const id = view.profiles[0]!.id;
    await store.select(id);
    await store.save(id, { accessToken: 'token', accessTokenExpiresAt: '2099-01-01T00:00:00Z', facebookUserId: 'u1', facebookUserName: 'Mike' }, 'facebook-server');
    await expect(store.save(id, { accessToken: 'other', accessTokenExpiresAt: '2099-01-01T00:00:00Z', facebookUserId: 'u2', facebookUserName: 'Other' }, 'facebook-server')).rejects.toThrow('不同 Facebook 用户');
    await store.clear(id);
    expect((await store.load()).selected?.accessToken).toBe('');
    expect(JSON.parse(await readFile(join(dir, 'authorization-profiles.json'), 'utf8')).profiles[0].accessToken).toBe('');
  });
  it('keeps both users after restart and resolves by Excel name rather than the selected user', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'fb-users-'));
    const store = new AuthorizationProfiles(dir);
    const first = await store.ensureLoginProfile();
    await store.save(first.selectedId, { accessToken: 'mike-token', accessTokenExpiresAt: '2099-01-01T00:00:00Z', facebookUserId: 'mike-id', facebookUserName: 'Mike' }, 'facebook-server');
    const second = await store.add('', '');
    await store.save(second.selectedId, { accessToken: 'ann-token', accessTokenExpiresAt: '2099-01-01T00:00:00Z', facebookUserId: 'ann-id', facebookUserName: 'Ann' }, 'facebook-server');
    const restarted = new AuthorizationProfiles(dir);
    const imported = session('100');
    await restarted.reconcile(imported);
    expect((await restarted.load()).profiles).toHaveLength(2);
    expect(imported.operators[0]?.authorizationProfileId).toBe(first.selectedId);
    expect((await restarted.forUser(defaultAutomationConfig(), ' Mike ')).accessToken).toBe('mike-token');
    expect((await restarted.forUser(defaultAutomationConfig(), 'Ann')).accessToken).toBe('ann-token');
    await expect(restarted.forUser(defaultAutomationConfig(), 'Unknown')).rejects.toThrow('尚未授权');
    await restarted.clear(second.selectedId);
    expect((await restarted.forUser(defaultAutomationConfig(), 'Mike')).accessToken).toBe('mike-token');
    await expect(restarted.forUser(defaultAutomationConfig(), '')).rejects.toThrow('Excel 没有用户名称');
  });
});
