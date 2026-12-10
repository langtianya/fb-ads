import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import type { AutomationConfig, PlannedTask } from '../../shared/types.js';
import {
  buildMetaCopyRequest,
  buildCopyEnhancements,
  buildMetaSourcePostRequest,
  readPageIdFromStoryId,
  buildMetaPostCopyUpdateRequest,
  buildMetaCreateAdRequest,
  buildMetaCreateCreativeRequest
} from './metaApi/copy/metaCopyRequests.js';
import { buildCustomMetaApiRequest } from './metaApi/debug/metaGraphDebugService.js';
import { buildMetaRuleApplyRequest } from './metaApi/rules/metaRuleService.js';
import {
  buildMetaBusinessesRequest,
  buildMetaPermissionsRequest,
  buildMetaBusinessAdAccountsRequest,
  buildMetaPageAccessTokensRequest,
  buildMetaPageDetailsRequest,
  buildMetaPagesRequest
} from './metaApi/assets/metaAssetService.js';
import type { MetaGraphTransportOptions } from './metaApi/metaApiContracts.js';
import { MetaApiRuntime } from './metaApiRuntime.js';
import { MetaGraphTransport } from './metaApi/metaGraphTransport.js';

function buildTestServices(options: MetaGraphTransportOptions = {}) {
  const runtime = new MetaApiRuntime(options);
  return Object.assign({}, runtime.assets, runtime.copy, runtime.rules, runtime.createAd, {
    listAdAccounts: runtime.assets.listAdAccounts.bind(runtime.assets),
    getAdAccountAssetSummary: runtime.assets.getAdAccountAssetSummary.bind(runtime.assets),
    listBusinesses: runtime.assets.listBusinesses.bind(runtime.assets),
    listPermissions: runtime.assets.listPermissions.bind(runtime.assets),
    sendCustomRequest: runtime.debug.sendCustomRequest.bind(runtime.assets),
    listPages: runtime.assets.listPages.bind(runtime.assets),
    getPageDetails: runtime.assets.getPageDetails.bind(runtime.assets),
    listSourceObjects: runtime.assets.listSourceObjects.bind(runtime.assets),
    prepareCopy: runtime.copy.prepareCopy.bind(runtime.copy),
    updateCopiedObject: runtime.copy.updateCopiedObject.bind(runtime.copy),
    completeLayeredCopy: runtime.copy.completeLayeredCopy.bind(runtime.copy)
  });
}
describe('buildCustomMetaApiRequest', () => {
  const config = { ...defaultAutomationConfig(), apiVersion: 'v25.0', accessToken: 'CURRENT_TOKEN' };

  it('normalizes relative URLs and overrides an entered access token', () => {
    expect(buildCustomMetaApiRequest({ method: 'GET', url: '/me/permissions?fields=id&access_token=OLD' }, config)).toEqual({
      method: 'GET',
      url: 'https://graph.facebook.com/v25.0/me/permissions',
      payload: { fields: 'id' }
    });
    expect(buildCustomMetaApiRequest({ method: 'POST', url: '/v24.0/me/feed?message=hello' }, config)).toEqual({
      method: 'POST',
      url: 'https://graph.facebook.com/v24.0/me/feed',
      payload: { message: 'hello' }
    });
  });

  it('accepts only secure graph.facebook.com URLs', () => {
    expect(() => buildCustomMetaApiRequest({ method: 'GET', url: 'http://graph.facebook.com/v25.0/me' }, config)).toThrow('只允许');
    expect(() => buildCustomMetaApiRequest({ method: 'GET', url: 'https://example.com/v25.0/me' }, config)).toThrow('只允许');
    expect(() => buildCustomMetaApiRequest({ method: 'GET', url: 'me' }, config)).toThrow('以 / 开头');
  });

  it('rejects invalid runtime request values before URL normalization', () => {
    expect(() => buildCustomMetaApiRequest({ method: 'DELETE', url: '/me' } as never, config))
      .toThrow('自定义 Meta API 请求只支持 GET 或 POST');
    expect(() => buildCustomMetaApiRequest({ method: 'GET', url: 1 } as never, config))
      .toThrow('自定义 Meta API 请求参数无效');
  });

  it('sends POST query parameters as JSON with the current token', async () => {
    let capturedInput = '';
    let capturedInit: RequestInit | undefined;
    const client = buildTestServices({
      fetch: async (input, init) => {
        capturedInput = input;
        capturedInit = init;
        return new Response(JSON.stringify({ id: 'created' }), { status: 200 });
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });
    await expect(client.sendCustomRequest({ method: 'POST', url: '/me/feed?message=hello&access_token=OLD' }, config))
      .resolves.toEqual({ id: 'created' });
    expect(capturedInput).toBe('https://graph.facebook.com/v25.0/me/feed');
    expect(JSON.parse(String(capturedInit?.body))).toEqual({ message: 'hello', access_token: 'CURRENT_TOKEN' });
  });
});

describe('non-original-post Page token preparation', () => {
  it('builds source Post reads with the supplied Page token and validates Story IDs', () => {
    const config = { ...defaultAutomationConfig(), apiVersion: 'v25.0', accessToken: 'USER_TOKEN' };
    expect(buildMetaSourcePostRequest('page-1_post-1', 'PAGE_TOKEN', config)).toEqual({
      method: 'GET',
      url: 'page-1_post-1',
      payload: {
        fields: 'id,message,full_picture,attachments{type,target,url,unshimmed_url,media,subattachments}',
        access_token: 'PAGE_TOKEN'
      }
    });
    expect(readPageIdFromStoryId('page-1_post-1')).toBe('page-1');
    expect(() => readPageIdFromStoryId('post-without-page')).toThrow('{page_id}_{post_id}');
  });

  it('loads Page tokens once, follows pagination, and selects tokens by effective Story Page ID', async () => {
    const requests: Array<{ method: string; path: string; token: string }> = [];
    const client = buildTestServices({
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const token = url.searchParams.get('access_token') ?? '';
        requests.push({ method: init?.method ?? 'GET', path: url.pathname, token });
        if (url.pathname === '/v25.0/source-adset/ads') {
          return jsonResponse({ data: [
            { id: 'ad-1', creative: { effective_object_story_id: 'page-2_post-1', object_story_id: 'page-1_old-post', body: 'One', object_url: 'https://example.com/1' } },
            { id: 'ad-2', creative: { object_story_id: 'page-1_post-2', body: 'Two', object_url: 'https://example.com/2' } }
          ] });
        }
        if (url.pathname === '/v25.0/me/accounts' && !url.searchParams.has('after')) {
          return jsonResponse({ data: [{ id: 'page-other', access_token: 'OTHER_TOKEN' }], paging: { next: 'https://graph.facebook.com/v25.0/me/accounts?after=next' } });
        }
        if (url.pathname === '/v25.0/me/accounts' && url.searchParams.get('after') === 'next') {
          return jsonResponse({ data: [
            { id: 'page-1', access_token: 'PAGE_1_TOKEN' },
            { id: 'page-2', access_token: 'PAGE_2_TOKEN' }
          ] });
        }
        if (url.pathname === '/v25.0/page-2_post-1') return jsonResponse({ id: 'page-2_post-1', full_picture: 'https://example.com/1.jpg' });
        if (url.pathname === '/v25.0/page-1_post-2') return jsonResponse({ id: 'page-1_post-2', full_picture: 'https://example.com/2.jpg' });
        throw new Error(`Unexpected Meta request ${url.pathname}${url.search}`);
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    const preparation = await client.prepareCopy(buildTask({
      sourceType: 'adset', sourceId: 'source-adset', copyInteractionMode: 'non-original-post'
    }), { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN', apiVersion: 'v25.0' });

    expect(preparation?.ads).toHaveLength(2);
    expect(requests.filter((request) => request.path === '/v25.0/me/accounts')).toHaveLength(2);
    expect(requests.filter((request) => request.path === '/v25.0/me/accounts').every((request) => request.token === 'USER_TOKEN')).toBe(true);
    expect(requests.find((request) => request.path === '/v25.0/page-2_post-1')?.token).toBe('PAGE_2_TOKEN');
    expect(requests.find((request) => request.path === '/v25.0/page-1_post-2')?.token).toBe('PAGE_1_TOKEN');
    expect(requests.find((request) => request.path === '/v25.0/source-adset/ads')?.token).toBe('USER_TOKEN');
    expect(requests.every((request) => request.method === 'GET')).toBe(true);
  });

  it('does not query Page tokens for complete specs and fails before POST when a matching token is absent', async () => {
    let scenario: 'complete' | 'missing' = 'complete';
    const requests: Array<{ method: string; path: string }> = [];
    const client = buildTestServices({
      fetch: async (input, init) => {
        const url = new URL(String(input));
        requests.push({ method: init?.method ?? 'GET', path: url.pathname });
        if (url.pathname === '/v25.0/source-adset/ads') {
          return jsonResponse({ data: scenario === 'complete'
            ? [{ id: 'ad-1', creative: { object_story_spec: { page_id: 'page-1', link_data: { link: 'https://example.com' } } } }]
            : [{ id: 'ad-1', creative: { object_story_id: 'page-missing_post-1', object_url: 'https://example.com' } }] });
        }
        if (url.pathname === '/v25.0/me/accounts') return jsonResponse({ data: [{ id: 'page-other', access_token: 'OTHER_TOKEN' }] });
        throw new Error(`Unexpected Meta request ${url.pathname}`);
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });
    const config = { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN', apiVersion: 'v25.0' };
    const task = buildTask({ sourceType: 'adset', sourceId: 'source-adset', copyInteractionMode: 'non-original-post' });

    await expect(client.prepareCopy(task, config)).resolves.toBeDefined();
    expect(requests.some((request) => request.path === '/v25.0/me/accounts')).toBe(false);

    scenario = 'missing';
    requests.length = 0;
    await expect(client.prepareCopy(task, config)).rejects.toThrow('Page page-missing');
    expect(requests.some((request) => request.method === 'POST')).toBe(false);
    expect(requests.some((request) => request.path.includes('page-other_post'))).toBe(false);
  });
});

describe('MetaGraphTransport network retry', () => {
  it('rejects unknown methods before rate limiting, fetch, or debug logging', async () => {
    let rateLimitCalls = 0;
    let fetchCalls = 0;
    let debugCalls = 0;
    const transport = new MetaGraphTransport({
      fetch: async () => {
        fetchCalls += 1;
        return new Response('{}', { status: 200 });
      },
      rateLimiter: {
        waitForSlot: async () => { rateLimitCalls += 1; },
        observeResponse: () => undefined
      },
      onDebugEntry: () => { debugCalls += 1; }
    });

    await expect(transport.send(
      { method: 'DELETE', url: 'https://graph.facebook.com/v25.0/me', payload: { access_token: 'SECRET' } } as never,
      defaultAutomationConfig()
    )).rejects.toThrow('自定义 Meta API 请求只支持 GET 或 POST');
    expect({ rateLimitCalls, fetchCalls, debugCalls }).toEqual({ rateLimitCalls: 0, fetchCalls: 0, debugCalls: 0 });
  });

  it('retries GET network failures every five seconds and makes at most three attempts', async () => {
    const waits: number[] = [];
    let requests = 0;
    const transport = new MetaGraphTransport({
      fetch: async () => {
        requests += 1;
        throw new TypeError('fetch failed');
      },
      waitForNetworkRetry: async (waitMs) => { waits.push(waitMs); },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    await expect(transport.send({ method: 'GET', url: 'https://graph.facebook.com/v25.0/me', payload: {} }, defaultAutomationConfig())).rejects.toThrow();
    expect(requests).toBe(3);
    expect(waits).toEqual([5_000, 5_000]);
  });

  it('does not retry POST network failures', async () => {
    const waits: number[] = [];
    let requests = 0;
    const transport = new MetaGraphTransport({
      fetch: async () => {
        requests += 1;
        throw new TypeError('fetch failed');
      },
      waitForNetworkRetry: async (waitMs) => { waits.push(waitMs); },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    await expect(transport.send({ method: 'POST', url: 'https://graph.facebook.com/v25.0/act_1/copies', payload: {} }, defaultAutomationConfig())).rejects.toThrow();
    expect(requests).toBe(1);
    expect(waits).toEqual([]);
  });
});

describe('buildMetaCopyRequest', () => {
  it('always asks Meta for a shallow copy so campaign children can be rebuilt manually', () => {
    const task = buildTask({ deepCopy: true });
    const request = buildMetaCopyRequest(task, defaultAutomationConfig());

    expect(request.payload.deep_copy).toBe(false);
  });
});

describe('buildMetaPostCopyUpdateRequest', () => {
  it('does not write the inheritance option into the regular status field', () => {
    const request = buildMetaPostCopyUpdateRequest(
      'new_campaign',
      buildTask({ initialStatus: 'INHERITED_FROM_SOURCE' as never }),
      {
        ...defaultAutomationConfig(),
        accessToken: 'TOKEN'
      }
    );

    expect(request.payload).toEqual({
      name: '系列副本 A',
    });
  });

  it('uses the trimmed campaign or ad set name for the copied top-level object', () => {
    const config = { ...defaultAutomationConfig(), accessToken: 'TOKEN' };

    expect(buildMetaPostCopyUpdateRequest(
      'new_campaign',
      buildTask({ sourceType: 'campaign', campaignName: '  新系列  ' }),
      config
    ).payload.name).toBe('新系列');
    expect(buildMetaPostCopyUpdateRequest(
      'new_adset',
      buildTask({ sourceType: 'adset', adsetName: '  新广告组  ' }),
      config
    ).payload.name).toBe('新广告组');
  });

  it('omits the name when the copied top-level name is empty', () => {
    const request = buildMetaPostCopyUpdateRequest(
      'new_campaign',
      buildTask({ campaignName: '   ' }),
      { ...defaultAutomationConfig(), accessToken: 'TOKEN' }
    );

    expect(request.payload).not.toHaveProperty('name');
  });
});

describe('buildMetaCreateAdRequest', () => {
  it('uses the configured ad name when rebuilding ads for an ad set copy', () => {
    const request = buildMetaCreateAdRequest(
      { id: 'source_ad', name: '源广告' },
      'new_adset',
      'creative_1',
      buildTask({ sourceType: 'adset', adName: '  广告组下的新广告  ' }),
      { ...defaultAutomationConfig(), accessToken: 'TOKEN' }
    );

    expect(request.payload.name).toBe('广告组下的新广告');
  });
});

describe('Meta copy service completeLayeredCopy', () => {
  it('copies a campaign by creating its ad sets and ads across paged Meta responses', async () => {
    const requests: Array<{
      method: string;
      pathname: string;
      search: string;
      payload: unknown;
    }> = [];
    const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const payload = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({
        method: init?.method ?? 'GET',
        pathname: url.pathname,
        search: url.search,
        payload
      });
      const body = readLayeredCopyResponse(url, payload);
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    const client = buildTestServices({
      fetch: fetchImpl,
      rateLimiter: {
        waitForSlot: async () => undefined,
        observeResponse: () => undefined
      }
    });
    const config = {
      ...defaultAutomationConfig(),
      accessToken: 'TOKEN',
      apiVersion: 'v21.0'
    };
    const task = buildTask({
      sourceId: 'source_campaign',
      accountId: 'act_123',
      deepCopy: true
    });

    const summary = await client.completeLayeredCopy('new_campaign', task, config);

    expect(summary).toEqual({
      required: true,
      adsetsCreated: 2,
      adsCreated: 2,
      creativesCreated: 0
    });
    expect(requests.filter((request) => request.pathname === '/v21.0/source_campaign/adsets')).toHaveLength(2);
    expect(requests.some((request) => request.pathname === '/v21.0/source_adset_1/ads')).toBe(true);
    expect(requests.some((request) => request.pathname === '/v21.0/source_adset_2/ads')).toBe(true);
    expect(requests.filter((request) => request.pathname === '/v21.0/act_123/adsets').map((request) => request.payload))
      .toEqual([
        expect.objectContaining({
          name: '组副本 A',
          campaign_id: 'new_campaign',
          daily_budget: 100,
          status: 'PAUSED'
        }),
        expect.objectContaining({
          name: '组副本 A',
          campaign_id: 'new_campaign',
          daily_budget: 100,
          status: 'PAUSED'
        })
      ]);
    expect(requests.filter((request) => request.pathname === '/v21.0/act_123/ads').map((request) => request.payload))
      .toEqual([
        expect.objectContaining({
          name: '广告副本 A',
          adset_id: 'new_adset_1',
          creative: { creative_id: 'creative_1' },
          status: 'PAUSED'
        }),
        expect.objectContaining({
          name: '广告副本 A',
          adset_id: 'new_adset_2',
          creative: { creative_id: 'creative_2' },
          status: 'PAUSED'
        })
      ]);
  });

  it('reports original-post campaign copy steps while rebuilding ad sets and ads', async () => {
    const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const payload = init?.body ? JSON.parse(String(init.body)) : undefined;
      return new Response(JSON.stringify(readLayeredCopyResponse(url, payload)), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    const client = buildTestServices({
      fetch: fetchImpl,
      rateLimiter: {
        waitForSlot: async () => undefined,
        observeResponse: () => undefined
      }
    });
    const config = {
      ...defaultAutomationConfig(),
      accessToken: 'TOKEN',
      apiVersion: 'v21.0'
    };
    const task = buildTask({
      sourceId: 'source_campaign',
      accountId: 'act_123',
      copyInteractionMode: 'original-post'
    });
    const progress: string[] = [];

    await client.completeLayeredCopy('new_campaign', task, config, {
      onProgress: (message) => progress.push(message)
    });

    expect(progress).toEqual(
      expect.arrayContaining([
        '查询源广告系列 source_campaign 下的广告组',
        '已找到 2 个源广告组',
        '查询源广告组 source_adset_1 下的广告',
        '创建新广告组：源广告组 1',
        '已创建新广告组 new_adset_1',
        '创建广告：源广告 1（原帖 creative_1）',
        '已创建广告 new_ad_1'
      ])
    );
  });

  it('creates original-post ads with inline enhancement specs instead of prebuilding ad creatives', async () => {
    const requests: Array<{
      method: string;
      pathname: string;
      payload: Record<string, unknown> | undefined;
    }> = [];
    const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname === '/v21.0/new_ad_1') {
        return new Response(JSON.stringify({ error: { message: 'readback unavailable', code: 100 } }), { status: 400 });
      }
      const payload = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
      requests.push({
        method: init?.method ?? 'GET',
        pathname: url.pathname,
        payload
      });

      if (url.pathname === '/v21.0/source_campaign/adsets') {
        return jsonResponse({ data: [{ id: 'source_adset_1', name: '源广告组 1', daily_budget: '100' }] });
      }

      if (url.pathname === '/v21.0/source_adset_1/ads') {
        return jsonResponse({
          data: [{
            id: 'source_ad_1',
            name: '源广告 1',
            creative: {
              name: '源素材 1',
              effective_object_story_id: 'page_1_post_1'
            }
          }]
        });
      }

      if (url.pathname === '/v21.0/act_123/adsets') {
        return jsonResponse({ id: 'new_adset_1' });
      }

      if (url.pathname === '/v21.0/act_123/adcreatives') {
        return jsonResponse({ id: 'new_creative_1' });
      }

      if (url.pathname === '/v21.0/act_123/ads') {
        return jsonResponse({ id: 'new_ad_1' });
      }

      throw new Error(`Unexpected Meta request ${url.pathname}`);
    };
    const client = buildTestServices({
      fetch: fetchImpl,
      rateLimiter: {
        waitForSlot: async () => undefined,
        observeResponse: () => undefined
      }
    });

    const summary = await client.completeLayeredCopy('new_campaign', buildTask({
      sourceId: 'source_campaign',
      accountId: 'act_123',
      copyInteractionMode: 'original-post',
      enableAdvancedCreativeEnhancements: true,
      enableRequiredCreativeEnhancements: true
    }), {
      ...defaultAutomationConfig(),
      accessToken: 'TOKEN',
      apiVersion: 'v21.0'
    });

    expect(summary).toEqual({
      required: true,
      adsetsCreated: 1,
      adsCreated: 1,
      creativesCreated: 0
    });
    expect(requests.some((request) => request.pathname === '/v21.0/act_123/adcreatives')).toBe(false);
    expect(requests.find((request) => request.pathname === '/v21.0/act_123/ads')?.payload)
      .toEqual(expect.objectContaining({
        name: '广告副本 A',
        adset_id: 'new_adset_1',
        creative: {
          object_story_id: 'page_1_post_1',
          degrees_of_freedom_spec: {
            creative_features_spec: {
              image_uncrop: { enroll_status: 'OPT_IN' },
              text_optimizations: {
                enroll_status: 'OPT_IN',
                customizations: {
                  text_extraction: { enroll_status: 'OPT_IN' }
                }
              },
              image_animation: { enroll_status: 'OPT_IN' },
              media_liquidity_animated_image: { enroll_status: 'OPT_IN' },
              inline_comment: { enroll_status: 'OPT_IN' },
              enhance_cta: { enroll_status: 'OPT_IN' }
            }
          },
          asset_feed_spec: {
            audios: [{ type: 'random' }]
          }
        },
        status: 'PAUSED'
      }));
  });
});

describe('buildMetaCreateCreativeRequest', () => {
  it('requests video enhancements on both copy paths and respects each enhancement group', () => {
    const config = defaultAutomationConfig();
    const task = buildTask({ copyInteractionMode: 'original-post', enableAdvancedCreativeEnhancements: true, enableRequiredCreativeEnhancements: true });
    const source = { object_story_id: 'page_post', video_id: 'video', image_hash: 'thumbnail' };
    const features = buildCopyEnhancements(source, task)?.creative_features_spec;
    expect(features).toMatchObject({
      video_auto_crop: { enroll_status: 'OPT_IN' },
      reveal_details_over_time: { enroll_status: 'OPT_IN' },
      ads_with_benefits: { enroll_status: 'OPT_IN' },
      video_uncrop: { enroll_status: 'OPT_IN' },
      video_filtering: { enroll_status: 'OPT_IN' }
    });
    expect(features).not.toHaveProperty('image_touchups');
    expect(features).not.toHaveProperty('standard_enhancements');
    const inline = buildMetaCreateAdRequest({ creative: source }, 'adset', 'creative', task, config).payload.creative as Record<string, unknown>;
    expect(inline.degrees_of_freedom_spec).toEqual({ creative_features_spec: features });
    const prepared = { page_id: 'page', video_data: { video_id: 'video' } };
    expect(buildMetaCreateCreativeRequest({ object_story_id: 'page_post' }, { ...task, copyInteractionMode: 'non-original-post' }, config, prepared).payload.degrees_of_freedom_spec).toEqual({ creative_features_spec: features });
    for (const creative of [{ object_story_spec: prepared }, { asset_feed_spec: { videos: [{ video_id: 'video' }] } }, { object_story_spec: { link_data: { child_attachments: [{ video_id: 'video' }] } } }]) {
      expect(buildCopyEnhancements(creative, task)?.creative_features_spec.video_filtering).toEqual({ enroll_status: 'OPT_IN' });
    }
    const advancedOnly = buildCopyEnhancements(source, { ...task, enableRequiredCreativeEnhancements: false })?.creative_features_spec;
    expect(advancedOnly).toHaveProperty('video_auto_crop');
    expect(advancedOnly).toHaveProperty('ads_with_benefits');
    expect(advancedOnly).toHaveProperty('video_uncrop');
    expect(advancedOnly).not.toHaveProperty('video_filtering');
    const requiredOnly = buildCopyEnhancements(source, { ...task, enableAdvancedCreativeEnhancements: false })?.creative_features_spec;
    expect(requiredOnly).toHaveProperty('video_filtering');
    expect(requiredOnly).not.toHaveProperty('video_auto_crop');
    expect(requiredOnly).not.toHaveProperty('reveal_details_over_time');
    expect(requiredOnly).not.toHaveProperty('ads_with_benefits');
    expect(requiredOnly).not.toHaveProperty('video_uncrop');
    expect(buildCopyEnhancements({ image_hash: 'image' }, task)?.creative_features_spec).not.toHaveProperty('ads_with_benefits');
    expect(buildCopyEnhancements({ image_hash: 'image' }, task)?.creative_features_spec).not.toHaveProperty('video_filtering');
  });
  it('adds image enhancements on both copy paths without applying the image bundle to video', () => {
    const config = defaultAutomationConfig();
    const source = { object_story_id: 'page_post', image_hash: 'hash', object_story_spec: { link_data: { image_hash: 'hash' } } };
    const task = buildTask({ copyInteractionMode: 'original-post', enableAdvancedCreativeEnhancements: true, enableRequiredCreativeEnhancements: true });
    const expected = buildCopyEnhancements(source, task);
    expect(expected?.creative_features_spec).toMatchObject({
      image_touchups: { enroll_status: 'OPT_IN' },
      image_brightness_and_contrast: { enroll_status: 'OPT_IN' },
      show_destination_blurbs: { enroll_status: 'OPT_IN' }
    });
    expect(expected?.creative_features_spec).not.toHaveProperty('standard_enhancements');
    const inline = buildMetaCreateAdRequest({ creative: source }, 'adset', 'creative', task, config).payload.creative as Record<string, unknown>;
    expect(inline.degrees_of_freedom_spec).toEqual(expected);
    expect(buildMetaCreateCreativeRequest(source, { ...task, copyInteractionMode: 'non-original-post' }, config).payload.degrees_of_freedom_spec).toEqual(expected);
    expect(buildCopyEnhancements({ video_id: 'video', image_hash: 'thumbnail' }, task)?.creative_features_spec).not.toHaveProperty('image_touchups');
    expect(buildCopyEnhancements(source, { ...task, enableRequiredCreativeEnhancements: false })?.creative_features_spec).not.toHaveProperty('show_destination_blurbs');
    expect(buildCopyEnhancements(source, { ...task, enableRequiredCreativeEnhancements: false, enableAdvancedCreativeEnhancements: false })).toBeUndefined();
  });
  it('creates an original-post creative with object story id and requested enhancement specs', () => {
    const request = buildMetaCreateCreativeRequest({
      name: '源素材',
      object_story_id: 'page_123_post_456'
    }, buildTask({
      copyInteractionMode: 'original-post',
      enableAdvancedCreativeEnhancements: true
    }), {
      ...defaultAutomationConfig(),
      accessToken: 'TOKEN'
    });

    expect(request.payload).toEqual({
      name: '源素材 - copy',
      object_story_id: 'page_123_post_456',
      degrees_of_freedom_spec: {
        creative_features_spec: {
          image_uncrop: { enroll_status: 'OPT_IN' },
          text_optimizations: {
            enroll_status: 'OPT_IN',
            customizations: {
              text_extraction: { enroll_status: 'OPT_IN' }
            }
          },
          image_animation: { enroll_status: 'OPT_IN' },
          media_liquidity_animated_image: { enroll_status: 'OPT_IN' }
        }
      },
      asset_feed_spec: {
        audios: [{ type: 'random' }]
      },
    });
  });

});

describe('Meta copy service updateCopiedObject', () => {
  it('skips ad set budget when the parent campaign already has a budget', async () => {
    const requests: Array<{
      method: string;
      pathname: string;
      searchParams: URLSearchParams;
      payload: Record<string, unknown> | undefined;
    }> = [];
    const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const payload = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
      requests.push({
        method: init?.method ?? 'GET',
        pathname: url.pathname,
        searchParams: url.searchParams,
        payload
      });

      if (url.pathname === '/v21.0/new_adset' && (init?.method ?? 'GET') === 'GET') {
        return new Response(JSON.stringify({
          id: 'new_adset',
          campaign_id: 'campaign_with_budget',
          campaign: {
            id: 'campaign_with_budget',
            daily_budget: '10000'
          }
        }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      }

      if (url.pathname === '/v21.0/new_adset' && init?.method === 'POST') {
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      }

      throw new Error(`Unexpected Meta request ${url.pathname}`);
    };
    const client = buildTestServices({
      fetch: fetchImpl,
      rateLimiter: {
        waitForSlot: async () => undefined,
        observeResponse: () => undefined
      }
    });
    const config = {
      ...defaultAutomationConfig(),
      accessToken: 'TOKEN',
      apiVersion: 'v21.0'
    };
    const task = buildTask({
      sourceType: 'adset',
      sourceName: '源广告组',
      sourceId: 'source_adset'
    });

    const result = await client.updateCopiedObject('new_adset', task, config);

    expect(result).toMatchObject({
      adSetBudgetSkipped: true,
      budgetSkipReason: '父级广告系列已设置预算，广告组不能同时设置预算'
    });
    const inspectRequest = requests[0];
    expect(inspectRequest.method).toBe('GET');
    expect(inspectRequest.searchParams.get('fields')).toBe('campaign_id,campaign{daily_budget,lifetime_budget}');
    const updateRequest = requests[1];
    expect(updateRequest.method).toBe('POST');
    expect(updateRequest.payload).toEqual({
      name: '组副本 A',
      status: 'PAUSED',
      start_time: '2026-06-09T18:00:00',
      targeting: {
        geo_locations: {
          countries: ['US']
        }
      },
      access_token: 'TOKEN'
    });
  });
});

describe('Meta API runtime usage reporting', () => {
  it('emits parsed Meta usage headers after a response', async () => {
    const usageEvents: unknown[] = [];
    const client = buildTestServices({
      onUsage: (usage) => {
        usageEvents.push(usage);
      },
      fetch: async () => new Response(JSON.stringify({
        data: [{ id: 'act_1', name: '广告账户 1' }]
      }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-app-usage': JSON.stringify({
            call_count: 81,
            total_time: 20,
            total_cputime: 12
          }),
          'x-ad-account-usage': JSON.stringify({
            acc_id_util_pct: 64,
            call_count: 45
          }),
          'x-business-use-case-usage': JSON.stringify({
            '123': [{
              type: 'ads_management',
              call_count: 92,
              total_time: 35,
              total_cputime: 42,
              estimated_time_to_regain_access: 2
            }]
          })
        }
      }),
      rateLimiter: {
        waitForSlot: async () => undefined,
        observeResponse: () => undefined
      }
    });

    await client.listSourceObjects('act_123', 'campaign', {
      ...defaultAutomationConfig(),
      accessToken: 'TOKEN',
      apiVersion: 'v21.0'
    });

    expect(usageEvents).toEqual([{
      method: 'GET',
      path: '/v21.0/act_123/campaigns',
      status: 200,
      snapshot: {
        maxPercentage: 92,
        retryAfterSeconds: 0,
        app: {
          callCount: 81,
          totalTime: 20,
          totalCpuTime: 12
        },
        adAccount: {
          callCount: 45,
          accountUtilization: 64
        },
        businessUseCases: [{
          type: 'ads_management',
          callCount: 92,
          totalTime: 35,
          totalCpuTime: 42,
          estimatedTimeToRegainAccessMinutes: 2
        }]
      }
    }]);
  });
});

describe('Meta API runtime rate-limit retry', () => {
  it('uses a fixed ten-minute retry delay for repeated code 17 responses', async () => {
    const waits: number[] = [];
    const retryEvents: Array<{ waitMs: number; attempt: number; selectedWaitMs: number }> = [];
    let requestCount = 0;
    const client = buildTestServices({
      waitForRateLimitRetry: async (waitMs) => {
        waits.push(waitMs);
      },
      onRateLimitRetry: (event) => {
        retryEvents.push({
          waitMs: event.waitMs,
          attempt: event.attempt,
          selectedWaitMs: event.diagnostics.waitDecision.selectedWaitMs
        });
      },
      fetch: async () => {
        requestCount += 1;
        if (requestCount <= 3) {
          return new Response(JSON.stringify({
            error: {
              message: '该广告账户的调用次数过多，请稍后重试。',
              code: 17,
              error_subcode: 2446079
            }
          }), {
            status: 400,
            headers: { 'content-type': 'application/json' }
          });
        }

        return new Response(JSON.stringify({
          data: [{ id: 'campaign_1', name: '广告系列 1' }]
        }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      },
      rateLimiter: {
        waitForSlot: async () => undefined,
        observeResponse: () => undefined
      }
    });

    const objects = await client.listSourceObjects('act_123', 'campaign', {
      ...defaultAutomationConfig(),
      accessToken: 'TOKEN',
      apiVersion: 'v21.0'
    });

    expect(objects).toEqual([{ id: 'campaign_1', name: '广告系列 1' }]);
    expect(waits).toEqual([600_000, 600_000, 600_000]);
    expect(retryEvents).toEqual([
      { waitMs: 600_000, attempt: 1, selectedWaitMs: 600_000 },
      { waitMs: 600_000, attempt: 2, selectedWaitMs: 600_000 },
      { waitMs: 600_000, attempt: 3, selectedWaitMs: 600_000 }
    ]);
  });

  it('keeps the retry delay fixed even when Meta recovery hints are present', async () => {
    const requests: string[] = [];
    const waits: number[] = [];
    const retryEvents: unknown[] = [];
    const client = buildTestServices({
      waitForRateLimitRetry: async (waitMs) => {
        waits.push(waitMs);
      },
      onRateLimitRetry: (event) => {
        retryEvents.push({
          ...event,
          waitUntil: '<dynamic>'
        });
      },
      fetch: async (input: string | URL | Request) => {
        const url = new URL(String(input));
        requests.push(url.toString());
        if (requests.length === 1) {
          return new Response(JSON.stringify({
            error: {
              message: '该广告账户的调用次数过多，请稍后重试。',
              error_user_msg: '该广告账户的调用次数过多，请稍后重试。',
              code: 17,
              error_subcode: 2446079,
              fbtrace_id: 'AmBTlIBK4UOZIIOkZBOKgDh'
            }
          }), {
            status: 400,
            headers: {
              'content-type': 'application/json',
              'retry-after': '120',
              'x-app-usage': '{"call_count":81,"total_time":10,"total_cputime":5}',
              'x-ad-account-usage': '{"acc_id_util_pct":98,"call_count":97}',
              'x-business-use-case-usage': '{"123":[{"type":"ads_management","call_count":99,"estimated_time_to_regain_access":12}]}'
            }
          });
        }

        return new Response(JSON.stringify({
          data: [{ id: 'campaign_1', name: '广告系列 1' }]
        }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        });
      },
      rateLimiter: {
        waitForSlot: async () => undefined,
        observeResponse: () => undefined
      }
    });

    const objects = await client.listSourceObjects('act_123', 'campaign', {
      ...defaultAutomationConfig(),
      accessToken: 'TOKEN',
      apiVersion: 'v21.0'
    });

    expect(objects).toEqual([{ id: 'campaign_1', name: '广告系列 1' }]);
    expect(requests).toHaveLength(2);
    expect(new URL(requests[0]).pathname).toBe('/v21.0/act_123/campaigns');
    expect(new URL(requests[1]).pathname).toBe('/v21.0/act_123/campaigns');
    expect(waits).toEqual([600_000]);
    expect(retryEvents).toEqual([{
      method: 'GET',
      path: '/v21.0/act_123/campaigns',
      status: 400,
      code: 17,
      subcode: 2446079,
      message: '该广告账户的调用次数过多，请稍后重试。',
      waitMs: 600_000,
      waitUntil: '<dynamic>',
      attempt: 1,
      maxAttempts: 3,
      diagnostics: {
        method: 'GET',
        path: '/v21.0/act_123/campaigns',
        status: 400,
        code: 17,
        subcode: 2446079,
        message: '该广告账户的调用次数过多，请稍后重试。',
        trace: 'AmBTlIBK4UOZIIOkZBOKgDh',
        headers: {
          'retry-after': '120',
          'x-app-usage': '{"call_count":81,"total_time":10,"total_cputime":5}',
          'x-ad-account-usage': '{"acc_id_util_pct":98,"call_count":97}',
          'x-business-use-case-usage': '{"123":[{"type":"ads_management","call_count":99,"estimated_time_to_regain_access":12}]}'
        },
        usageSnapshot: {
          maxPercentage: 99,
          retryAfterSeconds: 120,
          app: {
            callCount: 81,
            totalTime: 10,
            totalCpuTime: 5
          },
          adAccount: {
            accountUtilization: 98,
            callCount: 97
          },
          businessUseCases: [{
            type: 'ads_management',
            callCount: 99,
            estimatedTimeToRegainAccessMinutes: 12
          }]
        },
        waitDecision: {
          defaultWaitMs: 600_000,
          retryAfterMs: 120_000,
          businessRegainAccessMs: 720_000,
          selectedWaitMs: 600_000
        }
      }
    }]);
  });
});

describe('Meta asset service listAdAccounts', () => {
  it('explains Meta app-user permission errors in plain Chinese', async () => {
    const fetchImpl = async () => new Response(JSON.stringify({
      error: {
        message: 'Cannot call API for app 1552581249872722 on behalf of user 2430240154142789',
        code: 200,
        fbtrace_id: 'TRACE_ID'
      }
    }), {
      status: 400,
      headers: { 'content-type': 'application/json' }
    });
    const client = buildTestServices({
      fetch: fetchImpl,
      rateLimiter: {
        waitForSlot: async () => undefined,
        observeResponse: () => undefined
      }
    });

    await expect(client.listAdAccounts({ ...defaultAutomationConfig(), accessToken: 'TOKEN' }))
      .rejects
      .toThrow(
        'Meta API 授权权限不足：当前 Facebook 账号没有被 Meta 应用 1552581249872722 允许调用接口，无法查询或复制广告。请重新授权，或将该账号加入应用角色/完成应用上线审核；user=2430240154142789；code=200；trace=TRACE_ID'
      );
  });

  it('returns account basics without scanning campaign, adset, or ad assets', async () => {
    const requestedPaths: string[] = [];
    const fetchImpl = async (input: string | URL | Request) => {
      const url = new URL(String(input));
      requestedPaths.push(url.pathname);
      const body = readMockMetaResponse(url.pathname);
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    const client = buildTestServices({
      fetch: fetchImpl,
      rateLimiter: {
        waitForSlot: async () => undefined,
        observeResponse: () => undefined
      }
    });
    const accounts = await client.listAdAccounts({ ...defaultAutomationConfig(), accessToken: 'TOKEN' });

    expect(accounts).toEqual([
      {
        id: 'act_1',
        name: '空账户',
        account_status: 1
      },
      {
        id: 'act_2',
        name: '有广告账户',
        account_status: 1
      }
    ]);
    expect(requestedPaths).toEqual(['/v25.0/me/adaccounts']);
  });

  it('loads one account asset summary only when requested', async () => {
    const requestedPaths: string[] = [];
    const fetchImpl = async (input: string | URL | Request) => {
      const url = new URL(String(input));
      requestedPaths.push(url.pathname);
      return new Response(JSON.stringify(readMockMetaResponse(url.pathname)), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    const client = buildTestServices({
      fetch: fetchImpl,
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    await expect(client.getAdAccountAssetSummary('act_2', { ...defaultAutomationConfig(), accessToken: 'TOKEN' }))
      .resolves.toMatchObject({ campaignCount: 4, adsetCount: 3, adCount: 2 });
    expect(requestedPaths).toEqual([
      '/v25.0/act_2/campaigns',
      '/v25.0/act_2/adsets',
      '/v25.0/act_2/ads'
    ]);
  });
});

describe('Meta asset service listBusinesses', () => {
  it('builds the required read-only Business and ad-account requests', () => {
    const config = { ...defaultAutomationConfig(), apiVersion: 'v25.0', accessToken: 'TOKEN' };

    expect(buildMetaBusinessesRequest(config)).toEqual({
      method: 'GET',
      url: 'me/businesses',
      payload: {
        fields: 'id,name,verification_status',
        limit: '100',
      }
    });
    expect(buildMetaBusinessAdAccountsRequest('bm-1', 'owned_ad_accounts', config)).toEqual({
      method: 'GET',
      url: 'bm-1/owned_ad_accounts',
      payload: {
        fields: 'id,name,account_status',
        limit: '100',
      }
    });
    expect(buildMetaBusinessAdAccountsRequest('bm-1', 'client_ad_accounts', config).url)
      .toBe('bm-1/client_ad_accounts');
  });

  it('loads every Business and Owned/Client page while normalizing account status', async () => {
    const requestedUrls: URL[] = [];
    const fetchImpl = async (input: string | URL | Request) => {
      const url = new URL(String(input));
      requestedUrls.push(url);
      let body: unknown;
      if (url.pathname === '/v25.0/me/businesses' && !url.searchParams.has('after')) {
        body = {
          data: [{ id: 'bm-1', name: 'TL BM 866471', verification_status: 'verified' }],
          paging: { next: 'https://graph.facebook.com/v25.0/me/businesses?after=business-page-2' }
        };
      } else if (url.pathname === '/v25.0/me/businesses') {
        body = { data: [{ id: 'bm-2', name: 'Client BM', verification_status: 'not_verified' }] };
      } else if (url.pathname === '/v25.0/bm-1/owned_ad_accounts' && !url.searchParams.has('after')) {
        body = {
          data: [{ id: 'act_1490331819807004', name: 'Modern Block City-A2', account_status: '2' }],
          paging: { next: 'https://graph.facebook.com/v25.0/bm-1/owned_ad_accounts?after=owned-page-2' }
        };
      } else if (url.pathname === '/v25.0/bm-1/owned_ad_accounts') {
        body = { data: [{ id: 'act_2', name: 'Second Owned', account_status: 1 }] };
      } else if (url.pathname === '/v25.0/bm-1/client_ad_accounts') {
        body = { data: [{ id: 'act_3', name: 'Client Account', account_status: 101 }] };
      } else if (url.pathname === '/v25.0/bm-2/owned_ad_accounts') {
        body = { data: [] };
      } else if (url.pathname === '/v25.0/bm-2/client_ad_accounts') {
        body = { data: [{ id: 'act_4', name: 'Unknown Status', account_status: 'not-a-number' }] };
      } else {
        body = { error: { message: `unexpected request: ${url.pathname}` } };
      }
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    const client = buildTestServices({
      fetch: fetchImpl,
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    const businesses = await client.listBusinesses({ ...defaultAutomationConfig(), apiVersion: 'v25.0', accessToken: 'TOKEN' });

    expect(businesses).toEqual([
      {
        id: 'bm-1',
        name: 'TL BM 866471',
        verificationStatus: 'verified',
        adAccounts: [
          { id: 'act_1490331819807004', name: 'Modern Block City-A2', accountStatus: 2, relationship: 'owned' },
          { id: 'act_2', name: 'Second Owned', accountStatus: 1, relationship: 'owned' },
          { id: 'act_3', name: 'Client Account', accountStatus: 101, relationship: 'client' }
        ]
      },
      {
        id: 'bm-2',
        name: 'Client BM',
        verificationStatus: 'not_verified',
        adAccounts: [
          { id: 'act_4', name: 'Unknown Status', accountStatus: null, relationship: 'client' }
        ]
      }
    ]);
    expect(requestedUrls).toHaveLength(7);
    expect(requestedUrls[0].searchParams.get('fields')).toBe('id,name,verification_status');
    expect(requestedUrls.find((url) => url.pathname.endsWith('/owned_ad_accounts') && url.searchParams.has('fields'))?.searchParams.get('fields'))
      .toBe('id,name,account_status');
    expect(requestedUrls.find((url) => url.pathname.endsWith('/client_ad_accounts') && url.searchParams.has('fields'))?.searchParams.get('fields'))
      .toBe('id,name,account_status');
    expect(requestedUrls.every((url) => !url.pathname.includes('/copies'))).toBe(true);
  });

  it('identifies the failing page when Business pagination is interrupted', async () => {
    let requestCount = 0;
    const client = buildTestServices({
      fetch: async () => {
        requestCount += 1;
        return requestCount === 1
          ? new Response(JSON.stringify({
              data: [{ id: 'bm-1', name: 'First BM' }],
              paging: { next: 'https://graph.facebook.com/v25.0/me/businesses?after=next' }
            }), { status: 200 })
          : new Response(JSON.stringify({ error: { message: 'upstream unavailable', code: 2 } }), { status: 500 });
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    await expect(client.listBusinesses({ ...defaultAutomationConfig(), accessToken: 'TOKEN' }))
      .rejects.toThrow('Business 列表分页查询失败（第 2 页）');
  });
});

describe('Meta asset service listPermissions', () => {
  it('queries and normalizes every permission for the current Access Token', async () => {
    const config = { ...defaultAutomationConfig(), apiVersion: 'v25.0', accessToken: 'TOKEN' };
    expect(buildMetaPermissionsRequest(config)).toEqual({
      method: 'GET',
      url: 'me/permissions',
      payload: { limit: '100' }
    });

    const client = buildTestServices({
      fetch: async () => new Response(JSON.stringify({
        data: [
          { permission: 'pages_read_engagement', status: 'granted' },
          { permission: 'ads_management', status: 'declined' },
          { permission: '', status: 'granted' }
        ]
      }), { status: 200 }),
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    await expect(client.listPermissions(config)).resolves.toEqual([
      { permission: 'pages_read_engagement', status: 'granted' },
      { permission: 'ads_management', status: 'declined' }
    ]);
  });
});

describe('Meta asset service listPages', () => {
  it('builds the required read-only Page request', () => {
    const config = { ...defaultAutomationConfig(), apiVersion: 'v25.0', accessToken: 'TOKEN' };

    expect(buildMetaPagesRequest(config)).toEqual({
      method: 'GET',
      url: 'me/accounts',
      payload: {
        fields: 'id,name,tasks',
        limit: '100',
      }
    });
  });

  it('loads every Page while normalizing names and management tasks', async () => {
    const requestedUrls: URL[] = [];
    const client = buildTestServices({
      fetch: async (input) => {
        const url = new URL(String(input));
        requestedUrls.push(url);
        const body = url.searchParams.has('after')
          ? { data: [{ id: 'page-2', name: '', tasks: ['ANALYZE', 123, ''] }] }
          : {
              data: [
                { id: 'page-1', name: 'Test Page', tasks: ['ADVERTISE', 'CREATE_CONTENT'] },
                { name: 'Missing ID', tasks: ['ADVERTISE'] }
              ],
              paging: { next: 'https://graph.facebook.com/v25.0/me/accounts?after=page-2' }
            };
        return new Response(JSON.stringify(body), { status: 200 });
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    await expect(client.listPages({ ...defaultAutomationConfig(), apiVersion: 'v25.0', accessToken: 'TOKEN' }))
      .resolves.toEqual([
        { id: 'page-1', name: 'Test Page', tasks: ['ADVERTISE', 'CREATE_CONTENT'] },
        { id: 'page-2', name: 'page-2', tasks: ['ANALYZE'] }
      ]);
    expect(requestedUrls).toHaveLength(2);
    expect(requestedUrls[0].searchParams.get('fields')).toBe('id,name,tasks');
    expect(requestedUrls[0].searchParams.get('limit')).toBe('100');
    expect(requestedUrls.every((url) => !url.pathname.includes('/copies'))).toBe(true);
  });

  it('identifies the failing page when Page pagination is interrupted', async () => {
    let requestCount = 0;
    const client = buildTestServices({
      fetch: async () => {
        requestCount += 1;
        return requestCount === 1
          ? new Response(JSON.stringify({
              data: [{ id: 'page-1', name: 'First Page' }],
              paging: { next: 'https://graph.facebook.com/v25.0/me/accounts?after=next' }
            }), { status: 200 })
          : new Response(JSON.stringify({ error: { message: 'upstream unavailable', code: 2 } }), { status: 500 });
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    await expect(client.listPages({ ...defaultAutomationConfig(), accessToken: 'TOKEN' }))
      .rejects.toThrow('Page 列表分页查询失败（第 2 页）');
  });
});

describe('Meta asset service getPageDetails', () => {
  it('preserves the transport network message during Page Access Token lookup', async () => {
    const client = buildTestServices({
      fetch: async () => {
        throw new TypeError('fetch failed', {
          cause: Object.assign(new Error('Connect Timeout Error'), { code: 'UND_ERR_CONNECT_TIMEOUT' })
        });
      },
      waitForNetworkRetry: async () => undefined,
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    await expect(client.getPageDetails(
      { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN' },
      'page-1'
    )).rejects.toThrow('无法连接 Meta API：连接超时，请检查代理是否可用或当前网络能否访问 Facebook');
    await expect(client.getPageDetails(
      { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN' },
      'page-1'
    )).rejects.not.toThrow('Page Access Token 列表查询失败');
  });

  it('builds Page-token lookup and read-only Page details requests', () => {
    const config = { ...defaultAutomationConfig(), apiVersion: 'v25.0', accessToken: 'USER_TOKEN' };

    expect(buildMetaPageAccessTokensRequest(config)).toEqual({
      method: 'GET',
      url: 'me/accounts',
      payload: {
        fields: 'id,name,tasks,access_token',
        limit: '100',
      }
    });
    expect(buildMetaPageDetailsRequest('page-1', 'PAGE_TOKEN', config)).toEqual({
      method: 'GET',
      url: 'page-1',
      payload: {
        fields: 'id,name,category,picture{url},link',
        access_token: 'PAGE_TOKEN'
      }
    });
  });

  it('finds the requested Page across pagination and returns full profile details without leaking its token', async () => {
    const requestedUrls: URL[] = [];
    const debugEntries: unknown[] = [];
    const client = buildTestServices({
      fetch: async (input) => {
        const url = new URL(String(input));
        requestedUrls.push(url);
        if (url.pathname.endsWith('/me/accounts') && !url.searchParams.has('after')) {
          return new Response(JSON.stringify({
            data: [{ id: 'page-other', name: 'Other Page', access_token: 'OTHER_PAGE_TOKEN' }],
            paging: { next: 'https://graph.facebook.com/v25.0/me/accounts?after=next' }
          }), { status: 200 });
        }
        if (url.pathname.endsWith('/me/accounts')) {
          return new Response(JSON.stringify({
            data: [{ id: 'page-1', name: 'Test Page', tasks: ['ADVERTISE'], access_token: 'PAGE_TOKEN' }]
          }), { status: 200 });
        }
        return new Response(JSON.stringify({
          id: 'page-1',
          name: 'Test Page',
          category: 'Business service',
          picture: { data: { url: 'https://images.example.test/page-1.jpg' } },
          link: 'https://www.facebook.com/test-page'
        }), { status: 200 });
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined },
      onDebugEntry: (entry) => {
        debugEntries.push(entry);
      }
    });

    await expect(client.getPageDetails(
      { ...defaultAutomationConfig(), apiVersion: 'v25.0', accessToken: 'USER_TOKEN' },
      'page-1'
    )).resolves.toEqual({
      id: 'page-1',
      name: 'Test Page',
      category: 'Business service',
      pictureUrl: 'https://images.example.test/page-1.jpg',
      link: 'https://www.facebook.com/test-page'
    });

    expect(requestedUrls).toHaveLength(3);
    expect(requestedUrls[0].searchParams.get('fields')).toBe('id,name,tasks,access_token');
    expect(requestedUrls[2].pathname).toBe('/v25.0/page-1');
    expect(requestedUrls[2].searchParams.get('fields')).toBe('id,name,category,picture{url},link');
    expect(requestedUrls[2].searchParams.get('access_token')).toBe('PAGE_TOKEN');
    expect(JSON.stringify(debugEntries)).not.toContain('PAGE_TOKEN');
    expect(JSON.stringify(debugEntries)).not.toContain('OTHER_PAGE_TOKEN');
  });

  it('keeps optional Page profile fields explicit when Meta does not return them', async () => {
    const client = buildTestServices({
      fetch: async (input) => {
        const url = new URL(String(input));
        return new Response(JSON.stringify(url.pathname.endsWith('/me/accounts')
          ? { data: [{ id: 'page-1', access_token: 'PAGE_TOKEN' }] }
          : { id: 'page-1', name: 'Minimal Page' }), { status: 200 });
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    await expect(client.getPageDetails(
      { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN' },
      'page-1'
    )).resolves.toEqual({
      id: 'page-1',
      name: 'Minimal Page',
      category: null,
      pictureUrl: null,
      link: null
    });
  });

  it('reports inaccessible Pages and missing Page Access Tokens clearly', async () => {
    const buildClient = (data: unknown[]) => buildTestServices({
      fetch: async () => new Response(JSON.stringify({ data }), { status: 200 }),
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });
    const config = { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN' };

    await expect(buildClient([]).getPageDetails(config, 'page-1'))
      .rejects.toThrow('当前授权用户无法访问 Page page-1');
    await expect(buildClient([{ id: 'page-1', name: 'Test Page' }]).getPageDetails(config, 'page-1'))
      .rejects.toThrow('Page page-1 未返回 Page Access Token');
  });

  it('identifies the failing page when Page Access Token pagination is interrupted', async () => {
    let requestCount = 0;
    const client = buildTestServices({
      fetch: async () => {
        requestCount += 1;
        return requestCount === 1
          ? new Response(JSON.stringify({
              data: [{ id: 'page-other', access_token: 'OTHER_TOKEN' }],
              paging: { next: 'https://graph.facebook.com/v25.0/me/accounts?after=next' }
            }), { status: 200 })
          : new Response(JSON.stringify({ error: { message: 'upstream unavailable', code: 2 } }), { status: 500 });
      },
      rateLimiter: { waitForSlot: async () => undefined, observeResponse: () => undefined }
    });

    await expect(client.getPageDetails(
      { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN' },
      'page-1'
    )).rejects.toThrow('Page Access Token 列表分页查询失败（第 2 页）');
  });
});

describe('buildMetaRuleApplyRequest', () => {
  it('uses Meta semihourly schedule for the long-running rule schedule', () => {
    const request = buildMetaRuleApplyRequest('120247418452330708', buildTask(), defaultAutomationConfig());

    expect(request.payload.schedule_spec).toEqual({
      schedule_type: 'SEMI_HOURLY'
    });
  });

  it('uses Meta daily schedule when the rule template selects daily', () => {
    const config = {
      ...defaultAutomationConfig(),
      ruleTemplate: {
        ...defaultAutomationConfig().ruleTemplate,
        schedule: 'DAILY'
      }
    };

    const request = buildMetaRuleApplyRequest('120247418452330708', buildTask(), config);

    expect(request.payload.schedule_spec).toEqual({
      schedule_type: 'DAILY'
    });
  });

  it('adapts UI rule fields to current Graph API fields before sending them to Meta', () => {
    const config = withLegacyRuleTemplate(defaultAutomationConfig());
    const request = buildMetaRuleApplyRequest('120247418452330708', buildTask(), config);

    expect(request.payload.evaluation_spec).toEqual({
      evaluation_type: 'SCHEDULE',
      filters: [
        { field: 'campaign.id', operator: 'IN', value: ['120247418452330708'] },
        { field: 'entity_type', operator: 'EQUAL', value: 'CAMPAIGN' },
        { field: 'time_preset', operator: 'EQUAL', value: 'TODAY' },
        { field: 'spent', operator: 'GREATER_THAN', value: 20 },
        { field: 'cost_per_link_click', operator: 'GREATER_THAN', value: 1.2 }
      ]
    });
  });

  it('injects the current authorized user as the notification recipient when creating a rule', () => {
    const config = {
      ...defaultAutomationConfig(),
      facebookUserId: 'current-facebook-user',
      ruleTemplate: {
        ...defaultAutomationConfig().ruleTemplate,
        actionJson: JSON.stringify(
          {
            execution_type: 'PAUSE',
            execution_options: [
              { field: 'user_ids', value: ['old-facebook-user'] },
              { field: 'other_option', value: 'kept' }
            ]
          },
          null,
          2
        )
      }
    };

    const request = buildMetaRuleApplyRequest('120247418452330708', buildTask(), config);

    expect(request.payload.execution_spec).toEqual({
      execution_type: 'PAUSE',
      execution_options: [
        { field: 'other_option', value: 'kept' },
        { field: 'user_ids', value: ['current-facebook-user'] }
      ]
    });
  });

  it('strips stored notification recipients when no current authorized user is available', () => {
    const config = {
      ...defaultAutomationConfig(),
      facebookUserId: '',
      ruleTemplate: {
        ...defaultAutomationConfig().ruleTemplate,
        actionJson: JSON.stringify(
          {
            execution_type: 'PAUSE',
            execution_options: [
              { field: 'user_ids', value: ['old-facebook-user'] }
            ]
          },
          null,
          2
        )
      }
    };

    const request = buildMetaRuleApplyRequest('120247418452330708', buildTask(), config);

    expect(request.payload.execution_spec).toEqual({
      execution_type: 'PAUSE'
    });
  });
});

function withLegacyRuleTemplate(config: AutomationConfig): AutomationConfig {
  return {
    ...config,
    createRules: true,
    ruleTemplate: {
      ...config.ruleTemplate,
      applyLevel: 'campaign',
      enabled: true,
      conditionsJson: JSON.stringify({
        evaluation_type: 'SCHEDULE',
        filters: [
          { field: 'entity_ids', operator: 'IN', value: ['{{object_id}}'] },
          { field: 'entity_type', operator: 'EQUAL', value: '{{level}}' },
          { field: 'time_preset', operator: 'EQUAL', value: 'TODAY' },
          { field: 'spend', operator: 'GREATER_THAN', value: 20 },
          { field: 'cost_per_inline_link_click', operator: 'GREATER_THAN', value: 1.2 },
          { field: 'actions:purchase', operator: 'LESS_THAN', value: 1 }
        ]
      })
    }
  };
}
function buildTask(overrides: Partial<PlannedTask> = {}): PlannedTask {
  return {
    id: 'task-1',
    index: 1,
    operationMode: 'copy',
    sourceType: 'campaign',
    sourceName: '新互动广告系列',
    sourceId: '120240874361460708',
    campaignName: '系列副本 A',
    adsetName: '组副本 A',
    adName: '广告副本 A',
    accountId: 'act_123',
    pageId: 'page_123',
    copyInteractionMode: 'original-post',
    budgetLevel: 'adset',
    enableAdvancedCreativeEnhancements: false,
    enableRequiredCreativeEnhancements: false,
    deepCopy: false,
    budget: 1,
    currency: 'USD',
    country: 'US',
    scheduledStartTime: '2026-06-09T18:00:00',
    timezone: 'America/Los_Angeles',
    initialStatus: 'PAUSED',
    ruleTemplateId: 'campaign_pause_today_spend_20',
    status: 'pending',
    ...overrides
  };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  });
}

function readMockMetaResponse(pathname: string): unknown {
  const responses: Record<string, unknown> = {
    '/v25.0/me/adaccounts': {
      data: [
        { id: 'act_1', name: '空账户', account_status: 1 },
        { id: 'act_2', name: '有广告账户', account_status: 1 }
      ]
    },
    '/v25.0/act_1/campaigns': { data: [] },
    '/v25.0/act_1/adsets': { data: [] },
    '/v25.0/act_1/ads': { data: [] },
    '/v25.0/act_2/campaigns': {
      data: [
        { id: 'campaign_1', name: '新互动广告系列' },
        { id: 'campaign_2', name: '复购广告系列' },
        { id: 'campaign_3', name: '素材测试' },
        { id: 'campaign_4', name: '预算测试' }
      ]
    },
    '/v25.0/act_2/adsets': {
      data: [
        { id: 'adset_1', name: '新互动广告组' },
        { id: 'adset_2', name: '美国广告组' },
        { id: 'adset_3', name: '加拿大广告组' }
      ]
    },
    '/v25.0/act_2/ads': {
      data: [
        { id: 'ad_1', name: '新互动广告' },
        { id: 'ad_2', name: '复购广告' }
      ]
    }
  };

  const body = responses[pathname];
  if (!body) {
    throw new Error(`Unexpected Meta request ${pathname}`);
  }
  return body;
}

function readLayeredCopyResponse(url: URL, payload: unknown): unknown {
  if (url.pathname === '/v21.0/source_campaign/adsets' && !url.searchParams.has('page')) {
    return {
      data: [{
        id: 'source_adset_1',
        name: '源广告组 1',
        daily_budget: '100',
        billing_event: 'IMPRESSIONS',
        optimization_goal: 'REACH',
        bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
        targeting: {
          age_range: [18, 65],
          geo_locations: { countries: ['CA'] }
        }
      }],
      paging: {
        next: 'https://graph.facebook.com/v21.0/source_campaign/adsets?page=2'
      }
    };
  }

  if (url.pathname === '/v21.0/source_campaign/adsets' && url.searchParams.get('page') === '2') {
    return {
      data: [{
        id: 'source_adset_2',
        name: '源广告组 2',
        daily_budget: '100',
        billing_event: 'IMPRESSIONS',
        optimization_goal: 'REACH',
        targeting: {
          geo_locations: { countries: ['GB'] }
        }
      }]
    };
  }

  if (url.pathname === '/v21.0/source_adset_1/ads') {
    return {
      data: [{
        id: 'source_ad_1',
        name: '源广告 1',
        creative: { id: 'creative_1' }
      }]
    };
  }

  if (url.pathname === '/v21.0/source_adset_2/ads') {
    return {
      data: [{
        id: 'source_ad_2',
        name: '源广告 2',
        creative: { id: 'creative_2' }
      }]
    };
  }

  if (url.pathname === '/v21.0/act_123/adsets') {
    return {
      id: isRecord(payload) && payload.bid_strategy === 'LOWEST_COST_WITHOUT_CAP'
        ? 'new_adset_1'
        : 'new_adset_2'
    };
  }

  if (url.pathname === '/v21.0/act_123/ads') {
    return {
      id: isRecord(payload) && isRecord(payload.creative) && payload.creative.creative_id === 'creative_1'
        ? 'new_ad_1'
        : 'new_ad_2'
    };
  }

  throw new Error(`Unexpected layered copy request ${url.pathname}${url.search}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
