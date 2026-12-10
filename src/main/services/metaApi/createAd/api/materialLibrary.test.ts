import { describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../../../../shared/defaultConfig.js';
import { MetaGraphGateway } from '../../metaGraphGateway.js';
import { createMetaRateLimiter } from '../../../metaRateLimiter.js';
import { listCreateAdMaterialLibrary } from './materialLibrary.js';

describe('listCreateAdMaterialLibrary', () => {
  it('reads paged images, expands video details, and filters unavailable target videos', async () => {
    const requests: URL[] = [];
    const operations = new MetaGraphGateway({
      rateLimiter: createMetaRateLimiter({ minimumIntervalMs: 0 }),
      waitForNetworkRetry: async () => {},
      fetch: vi.fn(async (input) => {
        const url = new URL(String(input));
        requests.push(url);
        const path = url.pathname;
        if (path.endsWith('/adimages')) {
          if (url.searchParams.get('after') === 'next') return jsonResponse({ data: [] });
          return jsonResponse({
            data: [{ hash: 'image-too-small', name: 'small.jpg', url: 'https://example.com/small.jpg', width: 100, height: 100 },
              { hash: 'image-1', name: 'one.jpg', url: 'https://example.com/one.jpg', width: 600, height: 750 }],
            paging: { next: 'https://graph.facebook.com/v25.0/act_target/adimages?after=next' }
          });
        }
        if (path.endsWith('/advideos')) {
          return jsonResponse({ data: [{
            id: 'video-ready',
            title: 'ready.mp4',
            picture: 'https://example.com/ready.jpg',
            length: 5.1,
            status: { video_status: 'ready' }
          }, {
            id: 'video-processing',
            title: 'processing.mp4',
            status: { video_status: 'processing' }
          }] });
        }
        throw new Error(`Unexpected request ${path}`);
      })
    });
    const config = { ...defaultAutomationConfig(), accessToken: 'TOKEN' };

    const target = await listCreateAdMaterialLibrary(operations, 'act_target', config);
    expect(target).toEqual([
      expect.objectContaining({ kind: 'image', id: 'image-1', name: 'one.jpg', width: 600, height: 750 }),
    ]);
    expect(target.some((asset) => asset.id === 'image-too-small')).toBe(false);
    const source = await listCreateAdMaterialLibrary(operations, 'act_target', config, true);
    expect(source.some((asset) => asset.kind === 'video')).toBe(false);
    expect(requests.some((request) =>
      request.searchParams.get('fields') === 'id,title,picture,length,status'
    )).toBe(true);
    expect(requests.some((request) => request.pathname.endsWith('/video-ready'))).toBe(false);
  });
});

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  });
}
