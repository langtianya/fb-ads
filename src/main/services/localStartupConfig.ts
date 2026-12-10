import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  AuthorizationMode,
  ExternalGraphApiConfig,
  LocalMetaAppConfig,
  LocalStartupConfig,
  ProxyConfig,
  ProxyType
} from '../../shared/types.js';

export const LOCAL_STARTUP_CONFIG_FILE = 'fb-ads.local.json';

export async function loadLocalStartupConfig(searchDirs: string[]): Promise<LocalStartupConfig> {
  for (const dir of searchDirs) {
    const filePath = join(dir, LOCAL_STARTUP_CONFIG_FILE);
    const config = await readLocalConfigFile(filePath);
    if (config) {
      return config;
    }
  }

  return {};
}

export async function ensureLocalStartupConfig(
  softwareDir: string,
  searchDirs: string[],
  defaults: LocalStartupConfig
): Promise<LocalStartupConfig> {
  const loadedConfig = await loadLocalStartupConfig(searchDirs);
  await saveLocalStartupConfig(softwareDir, mergeLocalStartupConfig(defaults, loadedConfig));
  return loadedConfig;
}

async function readLocalConfigFile(filePath: string): Promise<LocalStartupConfig | null> {
  try {
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(stripJsonBom(raw)) as LocalStartupConfig & { proxy?: Partial<ProxyConfig> };
    const proxy = sanitizeProxyConfig(parsed.proxy);
    const metaApp = sanitizeLocalMetaAppConfig(parsed.metaApp);
    const externalGraphApi = sanitizeExternalGraphApiConfig(parsed.externalGraphApi);
    return {
      ...sanitizeAuthorizationConfig(parsed),
      ...(metaApp ? { metaApp } : {}),
      ...(externalGraphApi ? { externalGraphApi } : {}),
      ...(proxy ? { proxy } : {})
    };
  } catch (error) {
    if (isMissingFileError(error)) {
      return null;
    }
    return {};
  }
}

export async function saveLocalStartupConfig(dir: string, config: LocalStartupConfig): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, LOCAL_STARTUP_CONFIG_FILE),
    `${JSON.stringify(buildLocalStartupConfig(config), null, 2)}\n`,
    { encoding: 'utf8', mode: 0o600 }
  );
}

function stripJsonBom(raw: string): string {
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}

function sanitizeAuthorizationConfig(config: LocalStartupConfig): LocalStartupConfig {
  const result: LocalStartupConfig = {};
  if (typeof config.facebookOAuthWorkerUrl === 'string') {
    result.facebookOAuthWorkerUrl = config.facebookOAuthWorkerUrl;
  }
  return result;
}

function buildLocalStartupConfig(config: LocalStartupConfig): LocalStartupConfig {
  const proxy = sanitizeProxyConfig(config.proxy);
  const metaApp = sanitizeLocalMetaAppConfig(config.metaApp) ?? { appId: '', appSecret: '', clientToken: '' };
  const externalGraphApi = sanitizeExternalGraphApiConfig(config.externalGraphApi);
  return {
    facebookOAuthWorkerUrl: typeof config.facebookOAuthWorkerUrl === 'string' ? config.facebookOAuthWorkerUrl : '',
    metaApp,
    ...(externalGraphApi ? { externalGraphApi } : {}),
    ...(proxy ? { proxy } : {})
  };
}

function mergeLocalStartupConfig(
  defaults: LocalStartupConfig,
  loadedConfig: LocalStartupConfig
): LocalStartupConfig {
  const proxy = loadedConfig.proxy ?? defaults.proxy;
  const metaApp = loadedConfig.metaApp ?? defaults.metaApp;
  const externalGraphApi = loadedConfig.externalGraphApi ?? defaults.externalGraphApi;
  const mergedConfig: LocalStartupConfig = {
    ...defaults,
    ...loadedConfig
  };
  if (proxy) {
    mergedConfig.proxy = proxy;
  }
  if (metaApp) {
    mergedConfig.metaApp = metaApp;
  }
  if (externalGraphApi) {
    mergedConfig.externalGraphApi = externalGraphApi;
  }

  return mergedConfig;
}

function sanitizeExternalGraphApiConfig(
  value: ExternalGraphApiConfig | undefined
): ExternalGraphApiConfig | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  return {
    enabled: value.enabled === true,
    port: Number.isInteger(value.port) ? value.port : 0,
    token: typeof value.token === 'string' ? value.token : ''
  };
}

function sanitizeAuthorizationMode(value: unknown): AuthorizationMode | null {
  return value === 'access-token' || value === 'facebook-device' || value === 'facebook-server' ? value : null;
}

function sanitizeLocalMetaAppConfig(value: unknown): LocalMetaAppConfig | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const { appId, appSecret, clientToken } = value as Record<string, unknown>;
  const result: LocalMetaAppConfig = {
    appId: String(appId ?? ''),
    appSecret: String(appSecret ?? ''),
    clientToken: typeof clientToken === 'string' ? clientToken : ''
  };
  return result;
}

function sanitizeProxyConfig(proxy: Partial<ProxyConfig> | undefined): ProxyConfig | null {
  if (!proxy) {
    return null;
  }

  return {
    enabled: Boolean(proxy.enabled),
    type: sanitizeProxyType(proxy.type),
    host: String(proxy.host ?? ''),
    port: Number(proxy.port ?? 0),
    username: String(proxy.username ?? ''),
    password: String(proxy.password ?? '')
  };
}

function sanitizeProxyType(value: unknown): ProxyType {
  return value === 'https' || value === 'socks5' ? value : 'http';
}

function isMissingFileError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}
