import type { SourceType } from '../../../../../shared/types.js';
import { MetaApiError } from '../../metaApiErrors.js';

export interface MetaSourceAdSet {
  id?: string;
  name?: string;
  daily_budget?: string;
  lifetime_budget?: string;
  billing_event?: string;
  optimization_goal?: string;
  bid_strategy?: string;
  bid_amount?: number | string;
  bid_constraints?: Record<string, unknown>;
  targeting?: Record<string, unknown>;
  placement_soft_opt_out?: Record<string, unknown>;
  promoted_object?: Record<string, unknown>;
  attribution_spec?: unknown;
  destination_type?: string;
  start_time?: string;
  end_time?: string;
}

export interface MetaSourceCreative {
  id?: string;
  name?: string;
  object_story_id?: string;
  effective_object_story_id?: string;
  object_story_spec?: Record<string, unknown>;
  asset_feed_spec?: Record<string, unknown>;
  url_tags?: string;
  body?: string;
  title?: string;
  image_hash?: string;
  video_id?: string;
  object_url?: string;
  call_to_action_type?: string;
}

export interface MetaSourceAd {
  id?: string;
  name?: string;
  creative?: MetaSourceCreative;
  creative_asset_groups_spec?: Record<string, unknown>;
}

export interface MetaSourcePost {
  id?: string;
  message?: string;
  full_picture?: string;
  attachments?: {
    data?: Array<Record<string, unknown>>;
  };
}

export interface MetaPreparedAd {
  sourceAd: MetaSourceAd;
  objectStorySpec: Record<string, unknown>;
}

export interface MetaPreparedAdSet {
  sourceAdSet: MetaSourceAdSet;
  ads: MetaPreparedAd[];
}

export interface MetaCopyPreparation {
  mode: 'non-original-post';
  sourceType: SourceType;
  sourceId: string;
  adSets: MetaPreparedAdSet[];
  ads: MetaPreparedAd[];
}

/**
 * 原帖复制会复用源 Creative 或 object_story_id，所以新广告继续使用同一个帖子并保留互动数据。
 * 非原帖复制不会发送源 object_story_id；它必须提交完整 object_story_spec，让 Meta 创建一个新的
 * 未发布 Page 帖子，因此不会继承源帖已有的心情、评论和分享。
 */
export function buildNonOriginalPostStorySpec(
  sourceAd: MetaSourceAd,
  sourcePost?: MetaSourcePost
): Record<string, unknown> {
  const creative = sourceAd.creative;
  const adLabel = formatSourceAd(sourceAd);
  if (!creative) {
    throw new MetaApiError(`${adLabel}缺少广告素材，无法创建不继承互动的新帖子`);
  }

  assertNotDynamicCreative(creative, adLabel);
  const existingSpec = cloneRecord(creative.object_story_spec);
  if (existingSpec) {
    assertSupportedStorySpec(existingSpec, adLabel);
    // Graph reads may return both thumbnail representations, but writes reject
    // that combination (100/1443051). Normalize only the cloned source spec.
    if (isRecord(existingSpec.video_data)) {
      const video = existingSpec.video_data;
      const hash = readString(video, 'image_hash');
      const url = readString(video, 'image_url');
      delete video.image_hash;
      delete video.image_url;
      if (hash) video.image_hash = hash;
      else if (url) video.image_url = url;
    }
    return existingSpec;
  }

  const pageId = readStoryId(creative).split('_')[0]?.trim();
  if (!pageId) {
    throw new MetaApiError(`${adLabel}缺少 Page ID，无法创建不继承互动的新帖子`);
  }

  const attachment = sourcePost?.attachments?.data?.[0];
  const attachmentType = readString(attachment, 'type').toLowerCase();
  const message = creative.body?.trim() || sourcePost?.message?.trim() || '';
  const videoId = creative.video_id?.trim() || readNestedString(attachment, ['target', 'id']);
  if (videoId || attachmentType.includes('video')) {
    if (!videoId) {
      throw new MetaApiError(`${adLabel}是视频广告，但缺少可复用的视频 ID，无法创建新帖子`);
    }
    return {
      page_id: pageId,
      video_data: removeEmpty({
        video_id: videoId,
        message,
        title: creative.title?.trim(),
        call_to_action: buildCallToAction(creative.call_to_action_type, creative.object_url)
      })
    };
  }

  const link = creative.object_url?.trim()
    || readNestedString(attachment, ['target', 'url'])
    || readString(attachment, 'unshimmed_url')
    || readString(attachment, 'url');
  const imageHash = creative.image_hash?.trim();
  const isPhoto = attachmentType.includes('photo') || Boolean(imageHash && !link);
  if (isPhoto) {
    if (!imageHash) {
      throw new MetaApiError(`${adLabel}是图片帖子，但缺少 image_hash，无法可靠创建新帖子`);
    }
    return {
      page_id: pageId,
      photo_data: removeEmpty({ image_hash: imageHash, caption: message })
    };
  }

  if (!link) {
    throw new MetaApiError(`${adLabel}缺少落地页链接或媒体 ID，无法创建不继承互动的新帖子`);
  }
  return {
    page_id: pageId,
    link_data: removeEmpty({
      link,
      message,
      name: creative.title?.trim(),
      picture: sourcePost?.full_picture?.trim(),
      call_to_action: buildCallToAction(creative.call_to_action_type, link)
    })
  };
}

export function readNonOriginalPostStoryId(creative: MetaSourceCreative | undefined): string {
  return creative?.effective_object_story_id?.trim() || creative?.object_story_id?.trim() || '';
}

function assertSupportedStorySpec(spec: Record<string, unknown>, adLabel: string): void {
  const pageId = typeof spec.page_id === 'string' ? spec.page_id.trim() : '';
  if (!pageId) {
    throw new MetaApiError(`${adLabel}的 object_story_spec 缺少 Page ID`);
  }
  const contentKeys = ['link_data', 'photo_data', 'video_data'].filter((key) => isRecord(spec[key]));
  if (contentKeys.length !== 1) {
    throw new MetaApiError(`${adLabel}不是可可靠重建的单链接、单图或单视频素材`);
  }
  const linkData = isRecord(spec.link_data) ? spec.link_data : undefined;
  if (Array.isArray(linkData?.child_attachments) && linkData.child_attachments.length > 0) {
    throw new MetaApiError(`${adLabel}是轮播素材，当前非原帖复制暂不支持`);
  }
}

function assertNotDynamicCreative(creative: MetaSourceCreative, adLabel: string): void {
  const assetFeed = creative.asset_feed_spec;
  if (!assetFeed) {
    return;
  }
  const contentKeys = ['images', 'videos', 'bodies', 'titles', 'descriptions', 'link_urls', 'ad_formats'];
  if (contentKeys.some((key) => Array.isArray(assetFeed[key]) && (assetFeed[key] as unknown[]).length > 0)
    || Array.isArray(assetFeed.asset_customization_rules)) {
    throw new MetaApiError(`${adLabel}使用动态或多素材 Creative，当前非原帖复制暂不支持`);
  }
}

function buildCallToAction(type: string | undefined, link: string | undefined): Record<string, unknown> | undefined {
  const normalizedType = type?.trim();
  const normalizedLink = link?.trim();
  return normalizedType && normalizedType !== 'NO_BUTTON' && normalizedLink
    ? { type: normalizedType, value: { link: normalizedLink } }
    : undefined;
}

function formatSourceAd(sourceAd: MetaSourceAd): string {
  return `源广告 ${sourceAd.name?.trim() || sourceAd.id?.trim() || '未命名'} `;
}

function readStoryId(creative: MetaSourceCreative): string {
  return creative.effective_object_story_id?.trim() || creative.object_story_id?.trim() || '';
}

function readString(value: Record<string, unknown> | undefined, key: string): string {
  const candidate = value?.[key];
  return typeof candidate === 'string' ? candidate.trim() : '';
}

function readNestedString(value: Record<string, unknown> | undefined, path: string[]): string {
  let current: unknown = value;
  for (const key of path) {
    if (!isRecord(current)) {
      return '';
    }
    current = current[key];
  }
  return typeof current === 'string' ? current.trim() : '';
}

function removeEmpty(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined && entry !== ''));
}

function cloneRecord(value: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  return value ? JSON.parse(JSON.stringify(value)) as Record<string, unknown> : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
