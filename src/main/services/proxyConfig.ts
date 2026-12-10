import type { ProxyConfig } from '../../shared/types.js';

export interface NormalizedProxyConfig extends ProxyConfig {
  host: string;
  username: string;
  password: string;
}

export function normalizeProxyConfig(proxy: ProxyConfig | undefined): NormalizedProxyConfig | null {
  if (!proxy?.enabled) {
    return null;
  }

  return {
    enabled: true,
    type: proxy.type,
    host: proxy.host.trim(),
    port: Number(proxy.port),
    username: proxy.username.trim(),
    password: proxy.password
  };
}

export function buildProxyUri(proxy: ProxyConfig): string {
  const normalized = normalizeProxyConfig(proxy);
  if (!normalized) {
    throw new Error('代理未启用');
  }

  const url = new URL(`${normalized.type}://${normalized.host}:${normalized.port}`);
  if (normalized.username) {
    url.username = normalized.username;
  }
  if (normalized.password) {
    url.password = normalized.password;
  }

  return url.toString();
}
