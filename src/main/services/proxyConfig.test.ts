import { describe, expect, it } from 'vitest';
import type { ProxyConfig } from '../../shared/types.js';
import { buildProxyUri, normalizeProxyConfig } from './proxyConfig.js';

describe('proxyConfig', () => {
  it('returns null when proxy is disabled', () => {
    expect(
      normalizeProxyConfig({
        enabled: false,
        type: 'http',
        host: 'accel.ipflygates.com',
        port: 5001,
        username: 'user',
        password: 'pass'
      })
    ).toBeNull();
  });

  it('builds an authenticated HTTP proxy uri with encoded credentials', () => {
    const proxy: ProxyConfig = {
      enabled: true,
      type: 'http',
      host: ' accel.ipflygates.com ',
      port: 5001,
      username: 'user:name',
      password: 'p@ss word'
    };

    expect(buildProxyUri(proxy)).toBe('http://user%3Aname:p%40ss%20word@accel.ipflygates.com:5001/');
  });

  it('omits credentials when username and password are blank', () => {
    const proxy: ProxyConfig = {
      enabled: true,
      type: 'http',
      host: 'accel.ipflygates.com',
      port: 5001,
      username: '',
      password: ''
    };

    expect(buildProxyUri(proxy)).toBe('http://accel.ipflygates.com:5001/');
  });

  it('builds proxy uri with the selected proxy type', () => {
    expect(
      buildProxyUri({
        enabled: true,
        type: 'https',
        host: 'proxy.example.com',
        port: 8443,
        username: '',
        password: ''
      })
    ).toBe('https://proxy.example.com:8443/');

    expect(
      buildProxyUri({
        enabled: true,
        type: 'socks5',
        host: 'proxy.example.com',
        port: 1080,
        username: '',
        password: ''
      })
    ).toBe('socks5://proxy.example.com:1080');
  });
});
