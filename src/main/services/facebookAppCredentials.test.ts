import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  FACEBOOK_APP_CONFIG_FILE,
  loadFacebookAppCredentials
} from './facebookAppCredentials.js';
import { LOCAL_STARTUP_CONFIG_FILE } from './localStartupConfig.js';

let tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs) {
    await rm(dir, { recursive: true, force: true });
  }
  tempDirs = [];
});

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'fb-ads-app-credentials-'));
  tempDirs.push(dir);
  return dir;
}

async function writeCredentialsFile(
  directory: string,
  credentials: Record<string, unknown>
): Promise<void> {
  await writeFile(
    join(directory, FACEBOOK_APP_CONFIG_FILE),
    JSON.stringify(credentials),
    'utf8'
  );
}

async function writeLocalConfigFile(
  directory: string,
  config: Record<string, unknown>
): Promise<void> {
  await writeFile(
    join(directory, LOCAL_STARTUP_CONFIG_FILE),
    JSON.stringify(config),
    'utf8'
  );
}

describe('loadFacebookAppCredentials', () => {
  it('prefers credentials from environment variables', async () => {
    const directory = await makeTempDir();
    await writeCredentialsFile(directory, {
      appId: '999999',
      appSecret: 'file-secret'
    });

    const credentials = await loadFacebookAppCredentials([directory], {
      FB_ADS_META_APP_ID: '123456',
      FB_ADS_META_APP_SECRET: 'secret-value'
    });

    expect(credentials).toEqual({
      appId: '123456',
      appSecret: 'secret-value'
    });
  });

  it('falls back to files when environment variables are incomplete', async () => {
    const directory = await makeTempDir();
    await writeCredentialsFile(directory, {
      appId: '123456',
      appSecret: 'file-secret'
    });

    await expect(
      loadFacebookAppCredentials([directory], {
        FB_ADS_META_APP_ID: '999999'
      })
    ).resolves.toEqual({
      appId: '123456',
      appSecret: 'file-secret'
    });
  });

  it('falls back to files when environment variable credentials are invalid', async () => {
    const directory = await makeTempDir();
    await writeCredentialsFile(directory, {
      appId: '123456',
      appSecret: 'file-secret'
    });

    await expect(
      loadFacebookAppCredentials([directory], {
        FB_ADS_META_APP_ID: 'invalid-id',
        FB_ADS_META_APP_SECRET: 'environment-secret'
      })
    ).resolves.toEqual({
      appId: '123456',
      appSecret: 'file-secret'
    });
  });

  it('loads credentials from the first valid fb-ads.app.json', async () => {
    const firstDirectory = await makeTempDir();
    const secondDirectory = await makeTempDir();
    await writeCredentialsFile(firstDirectory, {
      appId: '123456',
      appSecret: 'first-secret'
    });
    await writeCredentialsFile(secondDirectory, {
      appId: '999999',
      appSecret: 'second-secret'
    });

    await expect(
      loadFacebookAppCredentials([firstDirectory, secondDirectory], {})
    ).resolves.toEqual({
      appId: '123456',
      appSecret: 'first-secret'
    });
  });

  it('loads credentials from fb-ads.local.json metaApp before standalone app config files', async () => {
    const directory = await makeTempDir();
    await writeLocalConfigFile(directory, {
      metaApp: {
        appId: '123456',
        appSecret: 'local-secret'
      }
    });
    await writeCredentialsFile(directory, {
      appId: '999999',
      appSecret: 'standalone-secret'
    });

    await expect(loadFacebookAppCredentials([directory], {})).resolves.toEqual({
      appId: '123456',
      appSecret: 'local-secret'
    });
  });

  it('preserves an optional client token from local Meta App credentials', async () => {
    const directory = await makeTempDir();
    await writeLocalConfigFile(directory, {
      metaApp: {
        appId: '123456',
        appSecret: 'local-secret',
        clientToken: 'client-token'
      }
    });

    await expect(loadFacebookAppCredentials([directory], {})).resolves.toEqual({
      appId: '123456',
      appSecret: 'local-secret',
      clientToken: 'client-token'
    });
  });

  it('continues to standalone app config files after an incomplete local metaApp config', async () => {
    const directory = await makeTempDir();
    await writeLocalConfigFile(directory, {
      metaApp: {
        appId: '',
        appSecret: ''
      }
    });
    await writeCredentialsFile(directory, {
      appId: '123456',
      appSecret: 'standalone-secret'
    });

    await expect(loadFacebookAppCredentials([directory], {})).resolves.toEqual({
      appId: '123456',
      appSecret: 'standalone-secret'
    });
  });

  it('continues searching after damaged or invalid credential files', async () => {
    const damagedDirectory = await makeTempDir();
    const invalidAppIdDirectory = await makeTempDir();
    const emptySecretDirectory = await makeTempDir();
    const validDirectory = await makeTempDir();
    await writeFile(
      join(damagedDirectory, FACEBOOK_APP_CONFIG_FILE),
      '{"appId":',
      'utf8'
    );
    await writeCredentialsFile(invalidAppIdDirectory, {
      appId: '123abc',
      appSecret: 'secret-value'
    });
    await writeCredentialsFile(emptySecretDirectory, {
      appId: '123456',
      appSecret: '   '
    });
    await writeCredentialsFile(validDirectory, {
      appId: '654321',
      appSecret: 'valid-secret'
    });

    await expect(
      loadFacebookAppCredentials(
        [
          damagedDirectory,
          invalidAppIdDirectory,
          emptySecretDirectory,
          validDirectory
        ],
        {}
      )
    ).resolves.toEqual({
      appId: '654321',
      appSecret: 'valid-secret'
    });
  });

  it('returns null when credentials are missing or invalid', async () => {
    const invalidDirectory = await makeTempDir();
    await writeCredentialsFile(invalidDirectory, {
      appId: 'not-numeric',
      appSecret: ''
    });

    await expect(
      loadFacebookAppCredentials([invalidDirectory], {})
    ).resolves.toBeNull();
    await expect(loadFacebookAppCredentials([], {})).resolves.toBeNull();
  });

});
