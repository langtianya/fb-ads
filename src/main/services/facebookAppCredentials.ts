import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LOCAL_STARTUP_CONFIG_FILE } from './localStartupConfig.js';

export const FACEBOOK_APP_CONFIG_FILE = 'fb-ads.app.json';

export interface FacebookAppCredentials {
  appId: string;
  appSecret: string;
  clientToken?: string;
}

export async function loadFacebookAppCredentials(
  searchDirs: string[],
  env: NodeJS.ProcessEnv = process.env
): Promise<FacebookAppCredentials | null> {
  const environmentCredentials = validateCredentials({
    appId: env.FB_ADS_META_APP_ID,
    appSecret: env.FB_ADS_META_APP_SECRET,
    clientToken: env.FB_ADS_META_APP_CLIENT_TOKEN
  });
  if (environmentCredentials) {
    return environmentCredentials;
  }

  for (const directory of searchDirs) {
    const localConfigCredentials = await readCredentialsFile(
      join(directory, LOCAL_STARTUP_CONFIG_FILE),
      readLocalMetaAppCredentials
    );
    if (localConfigCredentials) {
      return localConfigCredentials;
    }

    const credentials = await readCredentialsFile(
      join(directory, FACEBOOK_APP_CONFIG_FILE),
      validateCredentials
    );
    if (credentials) {
      return credentials;
    }
  }

  return null;
}

async function readCredentialsFile(
  filePath: string,
  readCredentials: (value: unknown) => FacebookAppCredentials | null
): Promise<FacebookAppCredentials | null> {
  try {
    const raw = await readFile(filePath, 'utf8');
    return readCredentials(JSON.parse(stripJsonBom(raw)));
  } catch {
    return null;
  }
}

function readLocalMetaAppCredentials(value: unknown): FacebookAppCredentials | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  return validateCredentials((value as Record<string, unknown>).metaApp);
}

function validateCredentials(value: unknown): FacebookAppCredentials | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const { appId, appSecret, clientToken } = value as Record<string, unknown>;
  if (
    typeof appId !== 'string' ||
    !/^\d+$/.test(appId) ||
    typeof appSecret !== 'string' ||
    !appSecret.trim()
  ) {
    return null;
  }

  return {
    appId,
    appSecret,
    ...(typeof clientToken === 'string' && clientToken.trim() ? { clientToken: clientToken.trim() } : {})
  };
}

function stripJsonBom(raw: string): string {
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}
