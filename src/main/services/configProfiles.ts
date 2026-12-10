import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import { stripRuleNotificationRecipientsFromActionJson } from '../../shared/ruleActionSpec.js';
import { resolveFirstSourceId, resolveFirstSourceName } from '../../shared/sourceMapping.js';
import type { AutomationConfig, ConfigProfile } from '../../shared/types.js';

export const CONFIG_PROFILES_FILE = 'config-profiles.json';

interface ConfigProfileStore {
  profiles: ConfigProfile[];
}

export async function loadConfigProfiles(dir: string): Promise<ConfigProfile[]> {
  try {
    const raw = await readFile(getProfileFilePath(dir), 'utf8');
    const parsed = JSON.parse(stripJsonBom(raw)) as Partial<ConfigProfileStore>;
    return Array.isArray(parsed.profiles)
      ? parsed.profiles.flatMap((profile) => {
        try { return [{ ...profile, config: sanitizeConfig(profile.config) }]; }
        catch { return []; }
      })
      : [];
  } catch (error) {
    if (isMissingFileError(error)) {
      return [];
    }
    return [];
  }
}

export async function saveConfigProfile(dir: string, config: AutomationConfig): Promise<ConfigProfile> {
  const profiles = await loadConfigProfiles(dir);
  const sanitizedConfig = sanitizeConfig(config);
  const name = buildProfileName(sanitizedConfig);
  const existing = profiles.find((profile) => profile.name === name);
  const profile: ConfigProfile = {
    id: existing?.id ?? buildProfileId(sanitizedConfig),
    name,
    updatedAt: new Date().toISOString(),
    config: sanitizedConfig
  };
  const nextProfiles = existing
    ? profiles.map((item) => (item.id === existing.id ? profile : item))
    : [profile, ...profiles];

  await writeProfileStore(dir, { profiles: nextProfiles });
  return profile;
}

function sanitizeConfig(config: AutomationConfig): AutomationConfig {
  const api = config.createAdApi;
  if (!config.createAdAccounts || typeof config.createAdAccounts !== 'object' || Array.isArray(config.createAdAccounts)) {
    throw new Error('配置缺少账户创建信息，请重新填写并保存');
  }
  if (!api || !['single', 'carousel', 'flexible'].includes(api.format)
    || !Array.isArray(api.materials)
    || [api.targetAccountId, api.targetPageId, api.targetPixelId].some(value => typeof value !== 'string')
    || api.materials.some(item => !item || typeof item.id !== 'string' || !['image', 'video'].includes(item.kind))) {
    throw new Error('配置不符合当前直接创建结构，请重新填写并保存');
  }
  const fields = new Set(Object.keys(defaultAutomationConfig()));
  const sanitized = Object.fromEntries(
    Object.entries(config).filter(([key]) => fields.has(key))
  ) as unknown as AutomationConfig;
  return {
    ...sanitized,
    createAdApi: {
      targetAccountId: api.targetAccountId,
      targetPageId: api.targetPageId,
      targetPixelId: api.targetPixelId,
      format: api.format,
      materials: api.materials.map(({ kind, id, name }) => ({ kind, id, ...(name?.trim() ? { name: name.trim() } : {}) }))
    },
    accessToken: '',
    accessTokenExpiresAt: '',
    facebookUserId: '',
    facebookUserName: '',
    ruleTemplate: {
      ...sanitized.ruleTemplate,
      actionJson: stripRuleNotificationRecipientsFromActionJson(sanitized.ruleTemplate.actionJson)
    }
  };
}

function getProfileFilePath(dir: string): string {
  return join(dir, CONFIG_PROFILES_FILE);
}

function buildProfileName(config: AutomationConfig): string {
  if (config.operationMode === 'create-ad') {
    const account = config.createAdApi.targetAccountId;
    return `${account || '未填广告账户'} / 创建${config.createAdObjective === 'engagement' ? '互动' : '销量'}广告`;
  }
  const sourceName = resolveFirstSourceName(config);
  const sourceId = resolveFirstSourceId(config);
  return `${config.accountId || '未填广告账户'} / ${sourceName || sourceId || '未填源对象'}`;
}

function buildProfileId(config: AutomationConfig): string {
  if (config.operationMode === 'create-ad') {
    const key = config.createAdApi.targetAccountId;
    return `${Date.now()}-${hashProfileKey(`${key}:create-ad:${config.createAdObjective}`)}`;
  }
  return `${Date.now()}-${hashProfileKey(`${config.accountId}:${resolveFirstSourceId(config)}`)}`;
}

function hashProfileKey(value: string): string {
  let hash = 0;
  for (const char of value) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash.toString(36);
}

async function writeProfileStore(dir: string, store: ConfigProfileStore): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(getProfileFilePath(dir), `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

function stripJsonBom(raw: string): string {
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}

function isMissingFileError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}
