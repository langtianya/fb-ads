import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import type { MetaApiDebugEntry } from '../../shared/types.js';
import { MetaApiRuntime } from './metaApiRuntime.js';

describe('Meta asset service debug events', () => {
  it('captures a successful response without exposing the access token', async () => {
    const entries: MetaApiDebugEntry[] = [];
    const client = buildClient(entries, async () => new Response(JSON.stringify({ data: [{ id: 'act_1', name: 'Account' }] }), { status: 200, headers: { 'x-fb-trace-id': 'TRACE_OK' } }));
    await client.listAdAccounts(buildConfig());
    const accountEntry = entries.find((entry) => entry.path === '/v25.0/me/adaccounts');
    expect(accountEntry).toMatchObject({ method: 'GET', status: 200, attempt: 1, tokenContext: 'user' });
    expect(JSON.stringify(entries)).not.toContain('TOKEN_SECRET');
    expect(accountEntry?.responseBody).toEqual({ data: [{ id: 'act_1', name: 'Account' }] });
  });

  it('captures non-JSON failures and translates fetch failures into readable messages', async () => {
    const entries: MetaApiDebugEntry[] = [];
    const nonJson = buildClient(entries, async () => new Response('upstream failure', { status: 502, statusText: 'Bad Gateway' }));
    await expect(nonJson.listAdAccounts(buildConfig())).rejects.toThrow('HTTP 502');
    const network = buildClient(entries, async () => { throw new Error('socket TOKEN_SECRET failed'); });
    await expect(network.listAdAccounts(buildConfig())).rejects.toThrow('socket TOKEN_SECRET failed');
    expect(entries[0]?.responseBody).toBe('upstream failure');
    expect(entries.slice(1)).toHaveLength(3);
    expect(entries[1]).toMatchObject({ status: null, networkError: 'socket [REDACTED] failed', attempt: 1 });
    expect(entries[3]).toMatchObject({ status: null, networkError: 'socket [REDACTED] failed', attempt: 3 });
  });

  it('explains connection timeouts instead of exposing fetch failed', async () => {
    const entries: MetaApiDebugEntry[] = [];
    const network = buildClient(entries, async () => {
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error('Connect Timeout Error'), { code: 'UND_ERR_CONNECT_TIMEOUT' })
      });
    });

    await expect(network.listAdAccounts(buildConfig())).rejects.toThrow(
      '无法连接 Meta API：连接超时，请检查代理是否可用或当前网络能否访问 Facebook'
    );
    expect(entries[0]).toMatchObject({
      status: null,
      networkError: '无法连接 Meta API：连接超时，请检查代理是否可用或当前网络能否访问 Facebook'
    });
  });

  it('provides a useful fallback when fetch does not expose its underlying cause', async () => {
    const entries: MetaApiDebugEntry[] = [];
    const network = buildClient(entries, async () => { throw new TypeError('fetch failed'); });

    await expect(network.listAdAccounts(buildConfig())).rejects.toThrow(
      '无法连接 Meta API，请检查网络或代理设置后重试'
    );
  });

  it('does not fail a real request when the debug callback fails', async () => {
    const runtime = new MetaApiRuntime({
      fetch: async () => new Response(JSON.stringify({ data: [] }), { status: 200 }),
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined },
      onDebugEntry: () => { throw new Error('debug unavailable'); }
    });
    const client = runtime.assets;
    await expect(client.listAdAccounts(buildConfig())).resolves.toEqual([]);
  });

  it('distinguishes Page-token requests from User-token requests without exposing either token', async () => {
    const entries: MetaApiDebugEntry[] = [];
    const runtime = new MetaApiRuntime({
      fetch: async (input) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith('/me/accounts')) {
          return new Response(JSON.stringify({ data: [{ id: 'page-1', access_token: 'PAGE_SECRET' }] }), { status: 200 });
        }
        return new Response(JSON.stringify({ id: 'page-1', name: 'Page' }), { status: 200 });
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined },
      onDebugEntry: (entry) => entries.push(entry)
    });
    const client = runtime.assets;

    await client.getPageDetails(buildConfig(), 'page-1');

    expect(entries.map((entry) => entry.tokenContext)).toEqual(['user', 'page']);
    expect(JSON.stringify(entries)).not.toContain('TOKEN_SECRET');
    expect(JSON.stringify(entries)).not.toContain('PAGE_SECRET');
  });

  it('records every rate-limit retry as a separate attempt', async () => {
    const entries: MetaApiDebugEntry[] = [];
    let callCount = 0;
    const runtime = new MetaApiRuntime({
      fetch: async () => {
        callCount += 1;
        return callCount === 1
          ? new Response(JSON.stringify({ error: { message: 'Rate limited', code: 4 } }), { status: 429 })
          : new Response(JSON.stringify({ id: 'act_1' }), { status: 200 });
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined },
      onDebugEntry: (entry) => entries.push(entry),
      waitForRateLimitRetry: async () => undefined,
      rateLimitRetryWaitMs: 0
    });
    const client = runtime.assets;
    await expect(client.probeAccount(buildConfig())).resolves.toEqual({ id: 'act_1' });
    expect(entries.map((entry) => ({ attempt: entry.attempt, status: entry.status }))).toEqual([
      { attempt: 1, status: 429 },
      { attempt: 2, status: 200 }
    ]);
  });
});

function buildClient(entries: MetaApiDebugEntry[], fetchImpl: (input: string, init?: RequestInit) => Promise<Response>) {
  const runtime = new MetaApiRuntime({
    fetch: fetchImpl,
    rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined },
    onDebugEntry: (entry) => entries.push(entry),
    waitForNetworkRetry: async () => undefined
  });
  return runtime.assets;
}

function buildConfig() {
  return { ...defaultAutomationConfig(), apiVersion: 'v25.0', accessToken: 'TOKEN_SECRET' };
}
