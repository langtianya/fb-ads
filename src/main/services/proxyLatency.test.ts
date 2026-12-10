import { describe, expect, it } from 'vitest';
import type { ProxyConfig } from '../../shared/types.js';
import { testProxyLatency } from './proxyLatency.js';

const baseProxy: ProxyConfig = {
  enabled: true,
  type: 'http',
  host: 'accel.ipflygates.com',
  port: 5001,
  username: 'user',
  password: 'pass'
};

describe('testProxyLatency', () => {
  it('measures average, max, and min latency through the configured proxy', async () => {
    const calls: Array<{ url: string; dispatcher?: unknown }> = [];
    const dispatcher = { id: 'proxy-dispatcher' };
    const times = [1000, 1100, 1100, 1500, 1500, 1900];

    const report = await testProxyLatency(baseProxy, {
      attempts: 3,
      now: () => times.shift() ?? 1700,
      createProxyDispatcher: () => dispatcher,
      fetch: async (url, init) => {
        calls.push({ url: String(url), dispatcher: init?.dispatcher });
        return new Response('{}', { status: 200 });
      }
    });

    expect(report).toEqual({
      ok: true,
      grade: 'good',
      averageMs: 300,
      maxMs: 400,
      minMs: 100,
      attempts: 3,
      errorMessage: ''
    });
    expect(calls).toHaveLength(3);
    expect(calls.every((call) => call.url === 'https://graph.facebook.com/')).toBe(true);
    expect(calls.every((call) => call.dispatcher === dispatcher)).toBe(true);
  });

  it('marks slow proxy latency as poor', async () => {
    const times = [0, 2500, 2500, 5100, 5100, 7600];

    await expect(
      testProxyLatency(baseProxy, {
        attempts: 3,
        now: () => times.shift() ?? 7600,
        createProxyDispatcher: () => ({}),
        fetch: async () => new Response('{}', { status: 200 })
      })
    ).resolves.toMatchObject({
      ok: true,
      grade: 'poor',
      averageMs: 2533,
      maxMs: 2600,
      minMs: 2500
    });
  });

  it('returns a poor result when proxy config is incomplete', async () => {
    await expect(
      testProxyLatency({ ...baseProxy, host: '' })
    ).resolves.toMatchObject({
      ok: false,
      grade: 'poor',
      errorMessage: '请先启用代理并填写代理主机和端口'
    });
  });
});
