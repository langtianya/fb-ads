import { describe, expect, it } from 'vitest';
import { buildNonOriginalPostStorySpec } from './metaNonOriginalPostCreative.js';
import { buildMetaCreateCreativeRequest } from '../metaCopyRequests.js';
import { createTaskPreview } from '../../../../domain/taskPlanner.js';
import { defaultAutomationConfig } from '../../../../../shared/defaultConfig.js';

describe('buildNonOriginalPostStorySpec', () => {
  it.each([
    [{ image_hash: 'hash', image_url: 'https://example.com/cover.jpg' }, { image_hash: 'hash' }],
    [{ image_hash: 'hash' }, { image_hash: 'hash' }],
    [{ image_url: 'https://example.com/cover.jpg' }, { image_url: 'https://example.com/cover.jpg' }],
    [{ image_hash: '  ', image_url: 'https://example.com/cover.jpg' }, { image_url: 'https://example.com/cover.jpg' }],
    [{ image_hash: null, image_url: '' }, {}],
    [{}, {}]
  ])('normalizes video thumbnails without mutating source data: %j', (thumbnail, expected) => {
    const content = { video_id: 'video_1', title: 'title', message: 'body', link_description: 'description', call_to_action: { type: 'LEARN_MORE', value: { link: 'https://example.com' } } };
    const source = { creative: { object_story_spec: { page_id: 'page_1', video_data: { ...content, ...thumbnail } } } };
    const before = structuredClone(source);
    const prepared = buildNonOriginalPostStorySpec(source);
    expect(prepared).toEqual({ page_id: 'page_1', video_data: { ...content, ...expected } });
    const config = { ...defaultAutomationConfig(), budgetLevel: 'adset' as const, accountId: 'act_1', sourceId: 'source_1', accessToken: 'token', startTime: '2099-06-09T00:05', campaignName: 'campaign', adsetName: 'adset', adName: 'ad', copyInteractionMode: 'non-original-post' as const };
    const task = createTaskPreview(config).tasks[0]!;
    const request = buildMetaCreateCreativeRequest(source.creative, task, config, prepared);
    expect(request.payload.object_story_spec).toEqual(prepared);
    expect(request.payload).not.toHaveProperty('object_story_id');
    expect(source).toEqual(before);
  });
  it('reuses a complete single-link object story spec without an original post id', () => {
    const spec = buildNonOriginalPostStorySpec({
      id: 'ad_1',
      creative: {
        object_story_id: '10001_20001',
        object_story_spec: { page_id: '10001', link_data: { link: 'https://example.com', message: 'hello' } }
      }
    });

    expect(spec).toEqual({ page_id: '10001', link_data: { link: 'https://example.com', message: 'hello' } });
    expect(spec).not.toHaveProperty('object_story_id');
  });

  it('rebuilds a link post from a story response', () => {
    expect(buildNonOriginalPostStorySpec({
      id: 'ad_1',
      creative: { object_story_id: '10001_20001', body: '正文', title: '标题', object_url: 'https://example.com' }
    }, { id: '10001_20001', message: '帖子正文', full_picture: 'https://example.com/image.jpg' }))
      .toEqual({
        page_id: '10001',
        link_data: {
          link: 'https://example.com',
          message: '正文',
          name: '标题',
          picture: 'https://example.com/image.jpg'
        }
      });
  });

  it('rebuilds single image and video posts', () => {
    expect(buildNonOriginalPostStorySpec({
      creative: { object_story_id: '10001_20001', image_hash: 'image_hash_1', body: '图片正文' }
    }, { attachments: { data: [{ type: 'photo' }] } })).toEqual({
      page_id: '10001',
      photo_data: { image_hash: 'image_hash_1', caption: '图片正文' }
    });
    expect(buildNonOriginalPostStorySpec({
      creative: { object_story_id: '10001_20002', video_id: 'video_1', body: '视频正文' }
    }, { attachments: { data: [{ type: 'video_inline' }] } })).toEqual({
      page_id: '10001',
      video_data: { video_id: 'video_1', message: '视频正文' }
    });
  });

  it('rejects carousel, dynamic creative and audio-only content', () => {
    expect(() => buildNonOriginalPostStorySpec({
      name: '轮播广告',
      creative: {
        object_story_spec: {
          page_id: 'page_1',
          link_data: { link: 'https://example.com', child_attachments: [{ link: 'https://example.com/1' }] }
        }
      }
    })).toThrow('轮播素材');
    expect(() => buildNonOriginalPostStorySpec({
      name: '动态广告',
      creative: { object_story_id: 'page_1_post_1', asset_feed_spec: { images: [{ hash: 'image_1' }] } }
    })).toThrow('动态或多素材');
    expect(() => buildNonOriginalPostStorySpec({
      name: '音乐广告',
      creative: { object_story_id: 'page_1_post_1', asset_feed_spec: { audios: [{ type: 'random' }] } }
    })).toThrow('缺少落地页链接或媒体 ID');
  });
});
