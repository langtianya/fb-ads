import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  buildDeviceLoginRequest,
  buildDeviceLoginStatusRequest,
  createClientAccessToken,
  readMetaAppCredentialsFromConfig
} = require('./test-facebook-device-login.cjs');

describe('test-facebook-device-login script helpers', () => {
  it('reads App ID, App Secret, and Client Token from local metaApp config', () => {
    expect(readMetaAppCredentialsFromConfig({
      metaApp: {
        appId: '123456',
        appSecret: 'app-secret',
        clientToken: 'client-token'
      }
    })).toEqual({
      appId: '123456',
      appSecret: 'app-secret',
      clientToken: 'client-token'
    });
  });

  it('builds Facebook device login requests with a client access token and requested ad scopes', () => {
    const request = buildDeviceLoginRequest({
      apiVersion: 'v25.0',
      credentials: {
        appId: '123456',
        appSecret: 'app-secret',
        clientToken: 'client-token'
      },
      scopes: ['ads_read', 'ads_management']
    });
    const body = new URLSearchParams(request.body);

    expect(request.url).toBe('https://graph.facebook.com/v25.0/device/login');
    expect(request.method).toBe('POST');
    expect(body.get('access_token')).toBe('123456|client-token');
    expect(body.get('scope')).toBe('ads_read,ads_management');
  });

  it('builds Facebook device login status polling requests', () => {
    const request = buildDeviceLoginStatusRequest({
      apiVersion: 'v25.0',
      credentials: {
        appId: '123456',
        appSecret: 'app-secret',
        clientToken: 'client-token'
      },
      code: 'long-device-code'
    });
    const body = new URLSearchParams(request.body);

    expect(request.url).toBe('https://graph.facebook.com/v25.0/device/login_status');
    expect(request.method).toBe('POST');
    expect(body.get('access_token')).toBe('123456|client-token');
    expect(body.get('code')).toBe('long-device-code');
  });

  it('creates a client access token from app id and client token', () => {
    expect(createClientAccessToken({
      appId: '123456',
      clientToken: 'client-token'
    })).toBe('123456|client-token');
  });
});
