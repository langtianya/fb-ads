import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import { CONFIG_PROFILES_FILE, loadConfigProfiles, saveConfigProfile } from './configProfiles.js';

let tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs) {
    await rm(dir, { recursive: true, force: true });
  }
  tempDirs = [];
});

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'fb-ads-config-profiles-'));
  tempDirs.push(dir);
  return dir;
}

describe('configProfiles', () => {
  it('rejects obsolete create structures and preserves other valid profiles', async () => {
    const dir = await makeTempDir();
    const config = defaultAutomationConfig();
    const valid = await saveConfigProfile(dir, config);
    const invalid = { ...valid, id: 'invalid', config: { ...config, createAdApi: { sourceCampaignId: 'obsolete' } } };
    await writeFile(join(dir, CONFIG_PROFILES_FILE), JSON.stringify({ profiles: [invalid, valid] }), 'utf8');
    expect((await loadConfigProfiles(dir)).map(profile => profile.id)).toEqual([valid.id]);
    await expect(saveConfigProfile(dir, invalid.config as typeof config)).rejects.toThrow('直接创建结构');
  });
  it('persists only current target material fields', async () => {
    const dir = await makeTempDir();
    const config = defaultAutomationConfig();
    Object.assign(config.createAdApi, { sourceAccountId: 'retired', sourceCampaignId: 'retired' });
    config.createAdApi.materials = [{ kind: 'image', id: 'hash', name: '素材.png' }];
    const saved = await saveConfigProfile(dir, config);
    expect(saved.config.createAdApi).not.toHaveProperty('sourceAccountId');
    expect(saved.config.createAdApi).not.toHaveProperty('sourceCampaignId');
    expect(saved.config.createAdApi.materials).toEqual([{ kind: 'image', id: 'hash', name: '素材.png' }]);
    expect((await loadConfigProfiles(dir))[0]?.config.createAdApi.materials).toEqual(saved.config.createAdApi.materials);
  });
  it('only saves fields from the current configuration schema', async () => {
    const dir = await makeTempDir();
    const profile = await saveConfigProfile(dir, {
      ...defaultAutomationConfig(),
      accountId: 'act_1',
      sourceId: 'source_1',
      retiredField: 'unused'
    } as ReturnType<typeof defaultAutomationConfig>);
    expect(profile.config).not.toHaveProperty('retiredField');
    expect((await loadConfigProfiles(dir))[0]?.config).not.toHaveProperty('retiredField');
    expect(profile.config.accountId).toBe('act_1');
  });
  it('removes legacy metaApp credentials when loading config profiles', async () => {
    const dir = await makeTempDir();
    const legacyConfig = {
      ...defaultAutomationConfig(),
      accountId: 'act_legacy',
      sourceId: '120000000000000',
      copyCount: 3,
      accessToken: 'legacy-token',
      accessTokenExpiresAt: '2026-08-11T06:48:49.349Z',
      facebookUserId: 'legacy-user',
      facebookUserName: 'Legacy User',
      appSecret: 'legacy-top-level-secret',
      metaApp: {
        appId: 'legacy-app-id',
        appSecret: 'legacy-app-secret'
      }
    };
    const {
      appSecret: _appSecret,
      metaApp: _metaApp,
      ...legacyConfigWithoutSecrets
    } = legacyConfig;
    const expectedConfig = {
      ...legacyConfigWithoutSecrets,
      accessToken: '',
      accessTokenExpiresAt: '',
      facebookUserId: '',
      facebookUserName: ''
    };

    await writeFile(
      join(dir, CONFIG_PROFILES_FILE),
      JSON.stringify({
        profiles: [
          {
            id: 'legacy-profile',
            name: 'Legacy profile',
            updatedAt: '2026-01-01T00:00:00.000Z',
            config: legacyConfig
          }
        ]
      }),
      'utf8'
    );

    const profiles = await loadConfigProfiles(dir);

    expect(profiles[0]?.config).toEqual(expectedConfig);
    expect(profiles[0]?.config).not.toHaveProperty('metaApp');
    expect(profiles[0]?.config).not.toHaveProperty('appSecret');
  });

  it('removes stored notification recipients when loading config profiles', async () => {
    const dir = await makeTempDir();
    const legacyConfig = {
      ...defaultAutomationConfig(),
      accountId: 'act_legacy',
      sourceId: '120000000000000',
      ruleTemplate: {
        ...defaultAutomationConfig().ruleTemplate,
        actionJson: JSON.stringify(
          {
            execution_type: 'PAUSE',
            execution_options: [
              { field: 'user_ids', value: ['old-facebook-user'] },
              { field: 'other_option', value: 'kept' }
            ]
          },
          null,
          2
        )
      }
    };

    await writeFile(
      join(dir, CONFIG_PROFILES_FILE),
      JSON.stringify({
        profiles: [
          {
            id: 'legacy-profile',
            name: 'Legacy profile',
            updatedAt: '2026-01-01T00:00:00.000Z',
            config: legacyConfig
          }
        ]
      }),
      'utf8'
    );

    const profiles = await loadConfigProfiles(dir);

    expect(JSON.parse(profiles[0]?.config.ruleTemplate.actionJson ?? '')).toEqual({
      execution_type: 'PAUSE',
      execution_options: [
        { field: 'other_option', value: 'kept' }
      ]
    });
  });

  it('saves and loads local config profiles', async () => {
    const dir = await makeTempDir();
    const config = {
      ...defaultAutomationConfig(),
      accountId: 'act_123',
      sourceId: '120000000000000'
    };

    const saved = await saveConfigProfile(dir, config);
    const profiles = await loadConfigProfiles(dir);

    expect(saved.name).toBe('act_123 / 120000000000000');
    expect(profiles).toHaveLength(1);
    expect(profiles[0]).toMatchObject({
      id: saved.id,
      name: saved.name,
      config
    });
  });

  it('removes legacy metaApp credentials before saving config profiles', async () => {
    const dir = await makeTempDir();
    const config = {
      ...defaultAutomationConfig(),
      accountId: 'act_legacy',
      sourceId: '120000000000000',
      copyCount: 3,
      accessToken: 'legacy-token',
      accessTokenExpiresAt: '2026-08-11T06:48:49.349Z',
      facebookUserId: 'legacy-user',
      facebookUserName: 'Legacy User',
      appSecret: 'legacy-top-level-secret',
      metaApp: {
        appId: 'legacy-app-id',
        appSecret: 'legacy-app-secret'
      }
    };
    const {
      appSecret: _appSecret,
      metaApp: _metaApp,
      ...configWithoutSecrets
    } = config;
    const expectedConfig = {
      ...configWithoutSecrets,
      accessToken: '',
      accessTokenExpiresAt: '',
      facebookUserId: '',
      facebookUserName: ''
    };

    const saved = await saveConfigProfile(dir, config);
    const stored = JSON.parse(await readFile(join(dir, CONFIG_PROFILES_FILE), 'utf8')) as {
      profiles: Array<{ config: unknown }>;
    };

    expect(saved.config).toEqual(expectedConfig);
    expect(saved.config).not.toHaveProperty('metaApp');
    expect(saved.config).not.toHaveProperty('appSecret');
    expect(stored.profiles[0]?.config).toEqual(expectedConfig);
    expect(stored.profiles[0]?.config).not.toHaveProperty('metaApp');
    expect(stored.profiles[0]?.config).not.toHaveProperty('appSecret');
  });

  it('removes notification recipients before saving config profiles', async () => {
    const dir = await makeTempDir();
    const config = {
      ...defaultAutomationConfig(),
      accountId: 'act_123',
      sourceId: '120000000000000',
      ruleTemplate: {
        ...defaultAutomationConfig().ruleTemplate,
        actionJson: JSON.stringify(
          {
            execution_type: 'PAUSE',
            execution_options: [
              { field: 'user_ids', value: ['current-facebook-user'] }
            ]
          },
          null,
          2
        )
      }
    };

    const saved = await saveConfigProfile(dir, config);
    const stored = JSON.parse(await readFile(join(dir, CONFIG_PROFILES_FILE), 'utf8')) as {
      profiles: Array<{ config: { ruleTemplate: { actionJson: string } } }>;
    };

    expect(JSON.parse(saved.config.ruleTemplate.actionJson)).toEqual({
      execution_type: 'PAUSE'
    });
    expect(JSON.parse(stored.profiles[0]?.config.ruleTemplate.actionJson ?? '')).toEqual({
      execution_type: 'PAUSE'
    });
  });

  it('updates an existing profile instead of adding a duplicate', async () => {
    const dir = await makeTempDir();
    const first = await saveConfigProfile(dir, {
      ...defaultAutomationConfig(),
      accountId: 'act_123',
      sourceId: '120000000000000',
      copyCount: 1
    });

    const second = await saveConfigProfile(dir, {
      ...defaultAutomationConfig(),
      accountId: 'act_123',
      sourceId: '120000000000000',
      copyCount: 2
    });
    const profiles = await loadConfigProfiles(dir);

    expect(second.id).toBe(first.id);
    expect(profiles).toHaveLength(1);
    expect(profiles[0]?.config.copyCount).toBe(2);
  });
});
