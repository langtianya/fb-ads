import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import { MetaApiRuntime } from './metaApiRuntime.js';

describe('MetaApiRuntime business-operation leases', () => {
  it('keeps a query lease across pagination gaps and releases it after completion', async () => {
    let releaseSecondPage!: () => void;
    const secondPageBlocked = new Promise<void>((resolve) => { releaseSecondPage = resolve; });
    let call = 0;
    const runtime = new MetaApiRuntime({
      fetch: async () => {
        call += 1;
        if (call === 1) {
          return jsonResponse({
            data: [{ id: 'act_1', name: 'One' }],
            paging: { next: 'https://graph.facebook.com/v25.0/me/adaccounts?after=next' }
          });
        }
        await secondPageBlocked;
        return jsonResponse({ data: [{ id: 'act_2', name: 'Two' }] });
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });
    const config = { ...defaultAutomationConfig(), accessToken: 'TOKEN' };
    const query = runtime.run('query', {}, () => runtime.assets.listAdAccounts(config));
    await waitUntil(() => call === 2);

    await expect(runtime.run('execution', {}, async () => undefined))
      .rejects.toThrow('已有 Meta API 请求正在处理');
    releaseSecondPage();
    await expect(query).resolves.toHaveLength(2);
    await expect(runtime.run('execution', {}, async () => 'ok')).resolves.toBe('ok');
  });

  it('rejects query and debug operations for the whole execution lease and releases on failure', async () => {
    const runtime = new MetaApiRuntime();
    let releaseExecution!: () => void;
    const blocked = new Promise<void>((resolve) => { releaseExecution = resolve; });
    const execution = runtime.run('execution', {}, () => blocked);

    await expect(runtime.run('query', {}, async () => undefined)).rejects.toThrow('Meta API 任务正在执行');
    await expect(runtime.run('debug', {}, async () => undefined)).rejects.toThrow('Meta API 任务正在执行');
    releaseExecution();
    await execution;

    await expect(runtime.run('query', {}, async () => { throw new Error('failed'); })).rejects.toThrow('failed');
    await expect(runtime.run('execution', {}, async () => 'released')).resolves.toBe('released');
  });
});

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

async function waitUntil(condition: () => boolean): Promise<void> {
  for (let index = 0; index < 50; index += 1) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error('condition not reached');
}
