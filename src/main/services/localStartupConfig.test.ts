import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import { ensureLocalStartupConfig, loadLocalStartupConfig, saveLocalStartupConfig } from './localStartupConfig.js';

let tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs) {
    await rm(dir, { recursive: true, force: true });
  }
  tempDirs = [];
});

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'fb-ads-local-config-'));
  tempDirs.push(dir);
  return dir;
}

describe('loadLocalStartupConfig', () => {
  it('loads external Graph API settings without exposing them to the runtime automation config', async () => {
    const configDir = await makeTempDir();
    await writeFile(
      join(configDir, 'fb-ads.local.json'),
      JSON.stringify({
        externalGraphApi: {
          enabled: true,
          port: 17321,
          token: 'AbCdEfGhIjKlMnOpQrStUv'
        }
      }),
      'utf8'
    );

    await expect(loadLocalStartupConfig([configDir])).resolves.toMatchObject({
      externalGraphApi: {
        enabled: true,
        port: 17321,
        token: 'AbCdEfGhIjKlMnOpQrStUv'
      }
    });
  });

  it('loads proxy settings from the first local config file found', async () => {
    const emptyDir = await makeTempDir();
    const configDir = await makeTempDir();
    await writeFile(
      join(configDir, 'fb-ads.local.json'),
      JSON.stringify({
        proxy: {
          enabled: true,
          type: 'http',
          host: 'accel.ipflygates.com',
          port: '5001',
          username: 'proxy-user',
          password: 'proxy-pass'
        }
      }),
      'utf8'
    );

    await expect(loadLocalStartupConfig([emptyDir, configDir])).resolves.toEqual({
      proxy: {
        enabled: true,
        type: 'http',
        host: 'accel.ipflygates.com',
        port: 5001,
        username: 'proxy-user',
        password: 'proxy-pass'
      }
    });
  });

  it('returns an empty config when no local file exists', async () => {
    const dir = await makeTempDir();

    await expect(loadLocalStartupConfig([dir])).resolves.toEqual({});
  });

  it('creates fb-ads.local.json in the software directory when no local file exists', async () => {
    const softwareDir = await makeTempDir();
    const fallbackDir = await makeTempDir();

    await expect(
      ensureLocalStartupConfig(softwareDir, [softwareDir, fallbackDir], defaultAutomationConfig())
    ).resolves.toEqual({});
    await expect(readFile(join(softwareDir, 'fb-ads.local.json'), 'utf8')).resolves.toBe(`${JSON.stringify({
      authorizationMode: 'facebook-server',
      accessToken: '',
      accessTokenExpiresAt: '',
      facebookUserId: '',
      facebookUserName: '',
      facebookOAuthWorkerUrl: '',
      metaApp: {
        appId: '',
        appSecret: '',
        clientToken: ''
      },
      proxy: defaultAutomationConfig().proxy
    }, null, 2)}\n`);
  });

  it('loads proxy settings from a UTF-8 BOM local config file', async () => {
    const configDir = await makeTempDir();
    await writeFile(
      join(configDir, 'fb-ads.local.json'),
      `\uFEFF${JSON.stringify({
        proxy: {
          enabled: true,
          type: 'http',
          host: 'accel.ipflygates.com',
          port: 5001,
          username: 'proxy-user',
          password: 'proxy-pass'
        }
      })}`,
      'utf8'
    );

    await expect(loadLocalStartupConfig([configDir])).resolves.toEqual({
      proxy: {
        enabled: true,
        type: 'http',
        host: 'accel.ipflygates.com',
        port: 5001,
        username: 'proxy-user',
        password: 'proxy-pass'
      }
    });
  });

  it('preserves supported proxy types from local config', async () => {
    const configDir = await makeTempDir();
    await writeFile(
      join(configDir, 'fb-ads.local.json'),
      JSON.stringify({
        proxy: {
          enabled: true,
          type: 'socks5',
          host: 'proxy.example.com',
          port: 1080,
          username: 'proxy-user',
          password: 'proxy-pass'
        }
      }),
      'utf8'
    );

    await expect(loadLocalStartupConfig([configDir])).resolves.toMatchObject({
      proxy: {
        type: 'socks5',
        port: 1080
      }
    });
  });

  it('loads authorization mode and token state from the local software config', async () => {
    const configDir = await makeTempDir();
    await writeFile(
      join(configDir, 'fb-ads.local.json'),
      JSON.stringify({
        authorizationMode: 'access-token',
        accessToken: 'manual-token',
        accessTokenExpiresAt: '',
        facebookUserId: '',
        facebookUserName: ''
      }),
      'utf8'
    );

    await expect(loadLocalStartupConfig([configDir])).resolves.toEqual({
      authorizationMode: 'access-token',
      accessToken: 'manual-token',
      accessTokenExpiresAt: '',
      facebookUserId: '',
      facebookUserName: ''
    });
  });

  it('keeps the explicitly selected current device authorization mode', async () => {
    const configDir = await makeTempDir();
    await writeFile(
      join(configDir, 'fb-ads.local.json'),
      JSON.stringify({
        authorizationMode: 'facebook-device',
        accessToken: '',
        accessTokenExpiresAt: '',
        facebookUserId: '',
        facebookUserName: '',
        facebookOAuthWorkerUrl: ''
      }),
      'utf8'
    );

    await expect(loadLocalStartupConfig([configDir])).resolves.toEqual({
      authorizationMode: 'facebook-device',
      accessToken: '',
      accessTokenExpiresAt: '',
      facebookUserId: '',
      facebookUserName: '',
      facebookOAuthWorkerUrl: ''
    });
  });

  it('keeps device authorization when an existing device token is present', async () => {
    const configDir = await makeTempDir();
    await writeFile(
      join(configDir, 'fb-ads.local.json'),
      JSON.stringify({
        authorizationMode: 'facebook-device',
        accessToken: 'device-token',
        accessTokenExpiresAt: '2026-08-11T06:48:49.349Z',
        facebookUserId: 'user-1',
        facebookUserName: 'Ada Account',
        facebookOAuthWorkerUrl: ''
      }),
      'utf8'
    );

    await expect(loadLocalStartupConfig([configDir])).resolves.toEqual({
      authorizationMode: 'facebook-device',
      accessToken: 'device-token',
      accessTokenExpiresAt: '2026-08-11T06:48:49.349Z',
      facebookUserId: 'user-1',
      facebookUserName: 'Ada Account',
      facebookOAuthWorkerUrl: ''
    });
  });

  it('ignores an unsupported authorization mode without migrating it', async () => {
    const configDir = await makeTempDir();
    await writeFile(
      join(configDir, 'fb-ads.local.json'),
      JSON.stringify({
        authorizationMode: 'facebook',
        accessToken: 'legacy-token',
        accessTokenExpiresAt: '2026-08-11T06:48:49.349Z',
        facebookUserId: 'user-1',
        facebookUserName: 'Ada Account'
      }),
      'utf8'
    );

    await expect(loadLocalStartupConfig([configDir])).resolves.toEqual({
      accessToken: 'legacy-token',
      accessTokenExpiresAt: '2026-08-11T06:48:49.349Z',
      facebookUserId: 'user-1',
      facebookUserName: 'Ada Account'
    });
  });

  it('ignores the legacy Cloudflare Worker server authorization url field', async () => {
    const configDir = await makeTempDir();
    await writeFile(
      join(configDir, 'fb-ads.local.json'),
      JSON.stringify({
        authorizationMode: 'facebook-server',
        facebookOAuthServerUrl: 'https://fb-auth.example.workers.dev'
      }),
      'utf8'
    );

    await expect(loadLocalStartupConfig([configDir])).resolves.toEqual({
      authorizationMode: 'facebook-server'
    });
  });

  it('saves proxy and authorization state to fb-ads.local.json in the selected directory', async () => {
    const configDir = await makeTempDir();
    const config = {
      ...defaultAutomationConfig(),
      authorizationMode: 'facebook-device' as const,
      facebookOAuthWorkerUrl: 'https://fb-auth.example.workers.dev',
      accessToken: 'long-token',
      accessTokenExpiresAt: '2026-08-11T06:48:49.349Z',
      facebookUserId: 'user-1',
      facebookUserName: 'Ada Account',
      metaApp: {
        appId: '123456',
        appSecret: 'local-secret',
        clientToken: ''
      },
      proxy: {
        enabled: true,
        type: 'socks5' as const,
        host: 'proxy.example.com',
        port: 1080,
        username: 'proxy-user',
        password: 'proxy-pass'
      }
    };

    await saveLocalStartupConfig(configDir, config);

    await expect(readFile(join(configDir, 'fb-ads.local.json'), 'utf8')).resolves.toBe(`${JSON.stringify({
      authorizationMode: 'facebook-device',
      accessToken: 'long-token',
      accessTokenExpiresAt: '2026-08-11T06:48:49.349Z',
      facebookUserId: 'user-1',
      facebookUserName: 'Ada Account',
      facebookOAuthWorkerUrl: 'https://fb-auth.example.workers.dev',
      metaApp: {
        appId: '123456',
        appSecret: 'local-secret',
        clientToken: ''
      },
      proxy: config.proxy
    }, null, 2)}\n`);
  });

  it('preserves the optional Meta App client token in local startup config', async () => {
    const configDir = await makeTempDir();

    await saveLocalStartupConfig(configDir, {
      authorizationMode: 'facebook-device',
      accessToken: '',
      accessTokenExpiresAt: '',
      facebookUserId: '',
      facebookUserName: '',
      facebookOAuthWorkerUrl: '',
      metaApp: {
        appId: '123456',
        appSecret: 'local-secret',
        clientToken: 'client-token'
      }
    });

    await expect(loadLocalStartupConfig([configDir])).resolves.toEqual({
      authorizationMode: 'facebook-device',
      accessToken: '',
      accessTokenExpiresAt: '',
      facebookUserId: '',
      facebookUserName: '',
      facebookOAuthWorkerUrl: '',
      metaApp: {
        appId: '123456',
        appSecret: 'local-secret',
        clientToken: 'client-token'
      }
    });
  });
});
