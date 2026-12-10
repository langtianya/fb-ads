import { describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../../shared/defaultConfig.js';
import { createMetaRateLimiter } from '../metaRateLimiter.js';
import { MetaGraphGateway, MetaGraphPaginationError } from './metaGraphGateway.js';

describe('MetaGraphGateway', () => {
  it('normalizes Graph paths, injects the current user token and follows pagination', async () => {
    const urls: URL[] = [];
    const gateway = createGateway(async (input) => {
      const url = new URL(String(input));
      urls.push(url);
      return jsonResponse(url.searchParams.get('after') === 'next'
        ? { data: [{ id: '2' }] }
        : {
            data: [{ id: '1' }],
            paging: { next: 'https://graph.facebook.com/v25.0/me/items?after=next' }
          });
    });
    const config = { ...defaultAutomationConfig(), apiVersion: 'invalid', accessToken: 'USER_TOKEN' };

    await expect(gateway.listAll<{ id: string }>('me/items', 'id', config))
      .resolves.toEqual([{ id: '1' }, { id: '2' }]);
    expect(urls.map((url) => url.pathname)).toEqual(['/v25.0/me/items', '/v25.0/me/items']);
    expect(urls.every((url) => url.searchParams.get('access_token') === 'USER_TOKEN')).toBe(true);
  });

  it('preserves explicit Page tokens and reports the exact failing page', async () => {
    let call = 0;
    const gateway = createGateway(async (input) => {
      const url = new URL(String(input));
      expect(url.searchParams.get('access_token')).toBe('PAGE_TOKEN');
      call += 1;
      if (call === 2) throw new Error('upstream unavailable');
      return jsonResponse({
        data: [{ id: '1' }],
        paging: { next: 'https://graph.facebook.com/v25.0/page/items?after=next' }
      });
    });
    const config = { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN' };

    await expect(gateway.listAll(
      'page/items',
      'id',
      config,
      { payload: { access_token: 'PAGE_TOKEN' } }
    )).rejects.toMatchObject({
      page: 2,
      originalError: expect.objectContaining({ message: 'upstream unavailable' })
    } satisfies Partial<MetaGraphPaginationError>);
  });

  it('does not own business-operation activity leases', async () => {
    const gateway = createGateway(async () => {
      throw new Error('offline');
    });

    await expect(gateway.get('me', 'id', defaultAutomationConfig())).rejects.toThrow('offline');
  });
});

function createGateway(
  fetch: (input: string, init?: RequestInit) => Promise<Response>,
  hooks: {} = {}
): MetaGraphGateway {
  return new MetaGraphGateway({
    fetch,
    rateLimiter: createMetaRateLimiter({ minimumIntervalMs: 0 }),
    waitForNetworkRetry: async () => {},
    networkMaxAttempts: 1,
    ...hooks
  });
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  });
}
