import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { emptyAuthorization, type AuthorizationProfile, type AuthorizationProfileStore, type AuthorizationProfilesView } from '../../shared/authorizationProfiles.js';
import type { ExcelImportSession } from '../../shared/excelBatch.js';
import type { AutomationConfig, FacebookAuthorizationState, AuthorizationMode } from '../../shared/types.js';

/** Sole persistent authority for credentials. All read/modify/write operations are serialized. */
export class AuthorizationProfiles {
  private state: AuthorizationProfileStore = { selectedId: '', profiles: [] };
  private tail: Promise<unknown> = Promise.resolve();
  private initialized = false;
  constructor(private readonly dir: string) {}

  private transaction<T>(action: () => Promise<T>): Promise<T> {
    const next = this.tail.then(async () => {
      if (!this.initialized) {
        try {
          const parsed = JSON.parse(await readFile(join(this.dir, 'authorization-profiles.json'), 'utf8')) as AuthorizationProfileStore;
          if (!Array.isArray(parsed.profiles) || typeof parsed.selectedId !== 'string'
            || parsed.profiles.some(p => !p.id || typeof p.bmId !== 'string' || typeof p.accessToken !== 'string')) throw new Error('授权档案格式无效');
          this.state = parsed;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        this.initialized = true;
      }
      return action();
    });
    this.tail = next.catch(() => undefined);
    return next;
  }

  private async persist(next: AuthorizationProfileStore) {
    await mkdir(this.dir, { recursive: true });
    const path = join(this.dir, 'authorization-profiles.json');
    const temp = `${path}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
    await rename(temp, path);
    this.state = next;
  }

  private view(): AuthorizationProfilesView {
    return structuredClone({ selectedId: this.state.selectedId,
      profiles: this.state.profiles.map(({ accessToken, ...profile }) => ({ ...profile, authorized: Boolean(accessToken) })),
      selected: this.state.profiles.find(p => p.id === this.state.selectedId) ?? null });
  }
  load() { return this.transaction(async () => this.view()); }
  ensureLoginProfile() { return this.transaction(async () => {
    if (!this.state.profiles.some(profile => profile.id === this.state.selectedId)) {
      const profile: AuthorizationProfile = { id: randomUUID(), bmId: '', displayName: '新用户',
        authorizationMode: 'facebook-server', ...emptyAuthorization };
      await this.persist({ selectedId: profile.id, profiles: [...this.state.profiles, profile] });
    }
    return this.view();
  }); }
  select(id: string) { return this.transaction(async () => {
    if (!this.state.profiles.some(p => p.id === id)) throw new Error('授权档案不存在');
    await this.persist({ ...this.state, selectedId: id });
    return this.view();
  }); }
  add(bmId: string, displayName: string) { return this.transaction(async () => {
    if (bmId.trim() && this.state.profiles.some(profile => profile.bmId === bmId.trim())) throw new Error('该 BM ID 已存在');
    const profile = { id: randomUUID(), bmId: bmId.trim(), displayName: displayName.trim() || '新用户', authorizationMode: 'facebook-server' as const, ...emptyAuthorization };
    await this.persist({ selectedId: profile.id, profiles: [...this.state.profiles, profile] });
    return this.view();
  }); }
  remove(id: string) { return this.transaction(async () => {
    if (!this.state.profiles.some(profile => profile.id === id)) throw new Error('授权档案不存在');
    const profiles = this.state.profiles.filter(profile => profile.id !== id);
    await this.persist({ selectedId: this.state.selectedId === id ? '' : this.state.selectedId, profiles });
    return this.view();
  }); }
  reconcile(session: ExcelImportSession) { return this.transaction(async () => {
    const profiles = structuredClone(this.state.profiles);
    for (const operator of session.operators) {
      const matches = this.state.profiles.filter(p => operator.displayName.trim()
        && p.facebookUserName.trim().toLocaleLowerCase() === operator.displayName.trim().toLocaleLowerCase());
      const unique = session.operators.filter(o => o.bmId === operator.bmId).length === 1;
      if (!unique || matches.length > 1 || operator.issue) {
        operator.issue ||= 'BM 与已有授权档案匹配不明确，请核对后重新导入';
        continue;
      }
      let profile = matches[0];
      operator.authorizationProfileId = profile?.id ?? '';
    }
    for (const row of session.rows) {
      const operator = session.operators.find(o => o.id === row.operatorId);
      if (operator?.issue) row.issue ||= operator.issue;
    }
    // Reimport must explicitly select a set before any account operation.
    await this.persist({ selectedId: this.state.selectedId, profiles });
    return this.view();
  }); }
  save(id: string, authorization: FacebookAuthorizationState, mode: AuthorizationMode) {
    return this.transaction(async () => {
      const profile = this.state.profiles.find(p => p.id === id);
      if (!profile) throw new Error('请先选择操作号');
      if (profile.facebookUserId && authorization.facebookUserId !== profile.facebookUserId) {
        throw new Error('授权返回了不同 Facebook 用户，请核对；如确需更换，请先清除该档案授权');
      }
      const updated = { ...profile, ...authorization, displayName: authorization.facebookUserName, authorizationMode: mode };
      await this.persist({ ...this.state, profiles: this.state.profiles.map(p => p.id === id ? updated : p) });
      return this.view();
    });
  }
  clear(id: string) { return this.transaction(async () => {
    if (!this.state.profiles.some(p => p.id === id)) throw new Error('授权档案不存在');
    await this.persist({ ...this.state, profiles: this.state.profiles.map(p => p.id === id ? { ...p, ...emptyAuthorization } : p) });
    return this.view();
  }); }
  async runtime(config: AutomationConfig): Promise<AutomationConfig> {
    const view = await this.load();
    const profile = view.selected;
    if (!profile || config.authorizationProfileId !== profile.id) throw new Error('操作号已切换或尚未选择，请重新查询');
    if (!profile.accessToken || (profile.accessTokenExpiresAt && (!Number.isFinite(Date.parse(profile.accessTokenExpiresAt))
      || Date.parse(profile.accessTokenExpiresAt) <= Date.now()))) throw new Error('当前操作号未授权或授权已过期');
    return { ...config, authorizationMode: profile.authorizationMode, accessToken: profile.accessToken,
      accessTokenExpiresAt: profile.accessTokenExpiresAt, facebookUserId: profile.facebookUserId, facebookUserName: profile.facebookUserName };
  }

  async forUser(config: AutomationConfig, userName: string): Promise<AutomationConfig> {
    const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
    if (!normalize(userName)) throw new Error('Excel 没有用户名称');
    return this.transaction(async () => {
      const matches = this.state.profiles.filter(profile => normalize(profile.facebookUserName) === normalize(userName));
      if (matches.length !== 1) throw new Error(matches.length ? `Excel 用户 ${userName} 对应多个授权，请核对` : `Excel 用户 ${userName} 尚未授权，请先增加用户并登录`);
      const profile = matches[0]!;
      if (!profile.accessToken || (profile.accessTokenExpiresAt && (!Number.isFinite(Date.parse(profile.accessTokenExpiresAt))
        || Date.parse(profile.accessTokenExpiresAt) <= Date.now()))) throw new Error(`Excel 用户 ${userName} 授权已过期或已清除，请重新登录`);
      return { ...config, authorizationProfileId: profile.id, authorizationMode: profile.authorizationMode,
        accessToken: profile.accessToken, accessTokenExpiresAt: profile.accessTokenExpiresAt,
        facebookUserId: profile.facebookUserId, facebookUserName: profile.facebookUserName };
    });
  }
}
