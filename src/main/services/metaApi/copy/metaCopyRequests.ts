import type { AutomationConfig, PlannedTask } from '../../../../shared/types.js';
import { MetaApiError } from '../metaApiErrors.js';
import type { MetaRequest, MetaResponseBody } from '../metaApiContracts.js';
import {
  readMetaAdCopyName,
  readMetaAdSetCopyName,
  readMetaTopLevelCopyName
} from './standard/metaCopyNaming.js';
import type {
  MetaSourceAd,
  MetaSourceAdSet,
  MetaSourceCreative
} from './standard/metaNonOriginalPostCreative.js';

export function readCopiedObjectId(body: MetaResponseBody, sourceType: PlannedTask['sourceType']): string {
  if (body.id) return body.id;
  if (sourceType === 'campaign' && body.copied_campaign_id) return body.copied_campaign_id;
  if (sourceType === 'adset' && body.copied_adset_id) return body.copied_adset_id;
  if (body.copied_ad_id) return body.copied_ad_id;
  return body.ad_object_ids?.find((item) => item.copied_id && (
    sourceType === 'campaign' ? item.ad_object_type === 'campaign' : item.ad_object_type === 'adset'
  ))?.copied_id ?? '';
}

export function buildMetaCopyRequest(task: PlannedTask, _config: AutomationConfig): MetaRequest {
  const statusOption = readConcreteInitialStatus(task.initialStatus);
  if (!statusOption) throw new MetaApiError('API 模式使用原始状态时，需要先读取源对象实际状态');
  return {
    method: 'POST',
    url: `${task.sourceId}/copies`,
    payload: {
      deep_copy: false,
      status_option: statusOption,
      ad_account_id: task.accountId,
      ...(task.sourceType === 'adset' ? { start_time: task.scheduledStartTime } : {})
    }
  };
}

export function buildMetaCampaignAdSetsRequest(campaignId: string, _config: AutomationConfig): MetaRequest {
  return {
    method: 'GET',
    url: `${campaignId}/adsets`,
    payload: {
      fields: [
        'id', 'name', 'daily_budget', 'lifetime_budget', 'billing_event', 'optimization_goal',
        'bid_strategy', 'bid_amount', 'targeting', 'promoted_object', 'attribution_spec',
        'destination_type', 'end_time'
      ].join(','),
      limit: '200'
    }
  };
}

export function buildMetaAdSetAdsRequest(adSetId: string, _config: AutomationConfig): MetaRequest {
  return {
    method: 'GET',
    url: `${adSetId}/ads`,
    payload: {
      fields: 'id,name,creative{id,name,object_story_id,effective_object_story_id,object_story_spec,asset_feed_spec,url_tags,body,title,image_hash,video_id,object_url,call_to_action_type}',
      limit: '200'
    }
  };
}

export function buildMetaSourcePostRequest(
  storyId: string,
  pageAccessToken: string,
  _config: AutomationConfig
): MetaRequest {
  return {
    method: 'GET',
    url: encodeURIComponent(storyId.trim()),
    payload: {
      fields: 'id,message,full_picture,attachments{type,target,url,unshimmed_url,media,subattachments}',
      access_token: pageAccessToken
    }
  };
}

export function readPageIdFromStoryId(storyId: string): string {
  const normalized = storyId.trim();
  const separator = normalized.indexOf('_');
  const pageId = separator > 0 ? normalized.slice(0, separator).trim() : '';
  const postId = separator > 0 ? normalized.slice(separator + 1).trim() : '';
  if (!pageId || !postId) {
    throw new MetaApiError(`帖子来源 ${normalized || '为空'} 不是有效的 {page_id}_{post_id} 格式，无法读取源帖子`);
  }
  return pageId;
}

export function buildMetaPageAccessTokensRequest(_config: AutomationConfig): MetaRequest {
  return { method: 'GET', url: 'me/accounts', payload: { fields: 'id,name,tasks,access_token', limit: '100' } };
}

export function buildMetaCopiedAdSetBudgetContextRequest(
  newAdSetId: string,
  _config: AutomationConfig
): MetaRequest {
  return { method: 'GET', url: newAdSetId, payload: { fields: 'campaign_id,campaign{daily_budget,lifetime_budget}' } };
}

export interface MetaPostCopyUpdateOptions { skipAdSetBudget?: boolean }

export function buildMetaPostCopyUpdateRequest(
  newObjectId: string,
  task: PlannedTask,
  _config: AutomationConfig,
  options: MetaPostCopyUpdateOptions = {}
): MetaRequest {
  const payload: Record<string, unknown> = {};
  const name = readMetaTopLevelCopyName(task);
  if (name) payload.name = name;
  const status = readConcreteInitialStatus(task.initialStatus);
  if (status) payload.status = status;
  if (task.sourceType === 'adset') {
    payload.start_time = task.scheduledStartTime;
    if (!options.skipAdSetBudget) payload.daily_budget = toMinorCurrencyUnits(task.budget);
    payload.targeting = { geo_locations: { countries: [task.country] } };
  }
  return { method: 'POST', url: newObjectId, payload };
}

export function buildMetaCreateAdSetRequest(
  sourceAdSet: MetaSourceAdSet,
  newCampaignId: string,
  task: PlannedTask,
  _config: AutomationConfig
): MetaRequest {
  const payload: Record<string, unknown> = {
    name: readMetaAdSetCopyName(task, sourceAdSet.name),
    campaign_id: newCampaignId,
    billing_event: sourceAdSet.billing_event,
    optimization_goal: sourceAdSet.optimization_goal,
    targeting: buildCopiedTargeting(sourceAdSet.targeting, task.country),
    promoted_object: cloneJsonObject(sourceAdSet.promoted_object),
    attribution_spec: cloneJsonValue(sourceAdSet.attribution_spec),
    destination_type: sourceAdSet.destination_type,
    start_time: task.scheduledStartTime
  };
  const status = readConcreteInitialStatus(task.initialStatus);
  if (status) payload.status = status;
  if (sourceAdSet.daily_budget !== undefined) payload.daily_budget = toMinorCurrencyUnits(task.budget);
  else if (sourceAdSet.lifetime_budget !== undefined) payload.lifetime_budget = toMinorCurrencyUnits(task.budget);
  copyOptional(sourceAdSet, payload, 'bid_strategy');
  copyOptional(sourceAdSet, payload, 'bid_amount');
  copyOptional(sourceAdSet, payload, 'end_time');
  return { method: 'POST', url: `${task.accountId}/adsets`, payload: removeEmptyPayloadValues(payload) };
}

export function buildMetaCreateCreativeRequest(
  sourceCreative: MetaSourceCreative,
  task: PlannedTask,
  _config: AutomationConfig,
  preparedObjectStorySpec?: Record<string, unknown>
): MetaRequest {
  if (usesOriginalPostCreative(task)) {
    const storyId = readOriginalPostStoryId(sourceCreative);
    if (!storyId) throw new MetaApiError('源广告素材缺少 object_story_id，无法创建带素材增强的原贴广告');
    return {
      method: 'POST',
      url: `${task.accountId}/adcreatives`,
      payload: removeEmptyPayloadValues({
        name: buildCopyName(sourceCreative.name, '复制素材'),
        object_story_id: storyId,
        degrees_of_freedom_spec: buildCopyEnhancements(sourceCreative, task),
        asset_feed_spec: buildAssetFeedSpec(sourceCreative.asset_feed_spec, task)
      })
    };
  }
  const payload = removeEmptyPayloadValues({
    name: buildCopyName(sourceCreative.name, '复制素材'),
    object_story_spec: cloneJsonObject(preparedObjectStorySpec ?? sourceCreative.object_story_spec),
    asset_feed_spec: buildAssetFeedSpec(sourceCreative.asset_feed_spec, task),
    url_tags: sourceCreative.url_tags,
    degrees_of_freedom_spec: buildCopyEnhancements({ ...sourceCreative, ...(preparedObjectStorySpec ? { object_story_spec: preparedObjectStorySpec } : {}) }, task)
  });
  if (!payload.object_story_spec) {
    throw new MetaApiError('源广告素材缺少可重建的 object_story_spec，无法创建非原贴广告');
  }
  return { method: 'POST', url: `${task.accountId}/adcreatives`, payload };
}

export function buildMetaCreateAdRequest(
  sourceAd: MetaSourceAd,
  newAdSetId: string,
  creativeId: string,
  task: PlannedTask,
  _config: AutomationConfig
): MetaRequest {
  const status = readConcreteInitialStatus(task.initialStatus);
  return {
    method: 'POST',
    url: `${task.accountId}/ads`,
    payload: {
      name: readMetaAdCopyName(task, sourceAd.name),
      adset_id: newAdSetId,
      creative: buildMetaAdCreativePayload(sourceAd, creativeId, task),
      ...(status ? { status } : {})
    }
  };
}

export function taskCreatesCreative(task: PlannedTask): boolean { return !usesOriginalPostCreative(task); }
export function shouldCreateOriginalPostCreative(task: PlannedTask): boolean {
  return usesOriginalPostCreative(task) && hasSelectedCreativeEnhancements(task);
}
export function usesOriginalPostCreative(task: PlannedTask): boolean {
  return task.copyInteractionMode === 'original-post';
}
export function readOriginalPostStoryId(sourceCreative: MetaSourceCreative): string {
  return sourceCreative.effective_object_story_id?.trim() || sourceCreative.object_story_id?.trim() || '';
}
export function hasBudgetValue(value: unknown): boolean {
  if (typeof value === 'number') return value > 0;
  if (typeof value !== 'string' || !value.trim()) return false;
  const number = Number(value.trim());
  return Number.isNaN(number) ? true : number > 0;
}

function buildMetaAdCreativePayload(sourceAd: MetaSourceAd, creativeId: string, task: PlannedTask): Record<string, unknown> {
  if (!shouldCreateOriginalPostCreative(task)) return { creative_id: creativeId };
  const creative = sourceAd.creative;
  if (!creative) throw new MetaApiError(`源广告 ${sourceAd.id ?? sourceAd.name ?? ''} 缺少广告素材，无法创建带素材增强的原贴广告`);
  const storyId = readOriginalPostStoryId(creative);
  if (!storyId) throw new MetaApiError('源广告素材缺少 object_story_id，无法创建带素材增强的原贴广告');
  return removeEmptyPayloadValues({
    object_story_id: storyId,
    degrees_of_freedom_spec: buildCopyEnhancements(creative, task),
    asset_feed_spec: buildAssetFeedSpec(creative.asset_feed_spec, task)
  });
}

type CreativeFeatureSpec = { enroll_status: 'OPT_IN'; customizations?: Record<string, CreativeFeatureSpec> };
const OPT_IN_FEATURE: CreativeFeatureSpec = { enroll_status: 'OPT_IN' };
const ADVANCED_FEATURES: Record<string, CreativeFeatureSpec> = {
  image_uncrop: OPT_IN_FEATURE,
  text_optimizations: { enroll_status: 'OPT_IN', customizations: { text_extraction: OPT_IN_FEATURE } },
  image_animation: OPT_IN_FEATURE,
  media_liquidity_animated_image: OPT_IN_FEATURE
};
const REQUIRED_FEATURES: Record<string, CreativeFeatureSpec> = {
  inline_comment: OPT_IN_FEATURE,
  enhance_cta: OPT_IN_FEATURE
};

function hasSelectedCreativeEnhancements(task: PlannedTask): boolean {
  return Boolean(task.enableAdvancedCreativeEnhancements || task.enableRequiredCreativeEnhancements);
}
export function buildCopyEnhancements(source: MetaSourceCreative, task: PlannedTask): { creative_features_spec: Record<string, CreativeFeatureSpec> } | undefined {
  const features: Record<string, CreativeFeatureSpec> = {};
  if (task.enableAdvancedCreativeEnhancements) addCreativeFeatures(features, ADVANCED_FEATURES);
  if (task.enableRequiredCreativeEnhancements) addCreativeFeatures(features, REQUIRED_FEATURES);
  const story = source.object_story_spec;
  const link = story?.link_data as Record<string, unknown> | undefined;
  const children = Array.isArray(link?.child_attachments) ? link.child_attachments : [];
  const feed = source.asset_feed_spec;
  const hasImages = Boolean(source.image_hash || link?.image_hash || link?.picture
    || children.some((child) => child.image_hash || child.picture)
    || (Array.isArray(feed?.images) && feed.images.length));
  const hasVideos = Boolean(source.video_id || story?.video_data
    || children.some((child) => child.video_id)
    || (Array.isArray(feed?.videos) && feed.videos.length));
  if (hasVideos) {
    // Public Advantage+ Creative fields: video touch-ups, detail reveal and filters.
    // Enrollment readback does not prove localized Ads Manager toggles are on.
    if (task.enableAdvancedCreativeEnhancements) {
      addCreativeFeatures(features, {
        video_auto_crop: OPT_IN_FEATURE, reveal_details_over_time: OPT_IN_FEATURE,
        // Same-ad diff after enabling layout details in Ads Manager. Both changed
        // to OPT_IN; keep them in the video advanced group and verify readback.
        ads_with_benefits: OPT_IN_FEATURE, video_uncrop: OPT_IN_FEATURE
      });
    }
    if (task.enableRequiredCreativeEnhancements) {
      addCreativeFeatures(features, { video_filtering: OPT_IN_FEATURE });
    }
  }
  if (hasImages && !hasVideos) {
    if (task.enableAdvancedCreativeEnhancements) {
      addCreativeFeatures(features, { image_touchups: OPT_IN_FEATURE, add_text_overlay: OPT_IN_FEATURE });
    }
    if (task.enableRequiredCreativeEnhancements) {
      addCreativeFeatures(features, { image_brightness_and_contrast: OPT_IN_FEATURE });
    }
    // Same image bundle as API creation. Its UI mapping still requires verification.
    // Never submit standard_enhancements: v25 rejects that field.
    if (task.enableAdvancedCreativeEnhancements && task.enableRequiredCreativeEnhancements) {
      addCreativeFeatures(features, {
        cv_transformation: OPT_IN_FEATURE, image_templates: OPT_IN_FEATURE,
        show_destination_blurbs: OPT_IN_FEATURE
      });
    }
  }
  return Object.keys(features).length ? { creative_features_spec: features } : undefined;
}
function addCreativeFeatures(target: Record<string, CreativeFeatureSpec>, source: Record<string, CreativeFeatureSpec>): void {
  for (const [key, value] of Object.entries(source)) target[key] = cloneJsonObject(value) as CreativeFeatureSpec;
}
function buildAssetFeedSpec(source: Record<string, unknown> | undefined, task: PlannedTask): Record<string, unknown> | undefined {
  const spec = cloneJsonObject(source) ?? {};
  if (task.enableAdvancedCreativeEnhancements) spec.audios = [{ type: 'random' }];
  return Object.keys(spec).length ? spec : undefined;
}
function readConcreteInitialStatus(status: PlannedTask['initialStatus']): 'PAUSED' | 'ACTIVE' | null {
  return status === 'PAUSED' || status === 'ACTIVE' ? status : null;
}
function toMinorCurrencyUnits(amount: number): number { return Math.round(amount * 100); }
function buildCopyName(name: string | undefined, fallback: string): string { return `${name?.trim() || fallback} - copy`; }
function buildCopiedTargeting(source: Record<string, unknown> | undefined, country: string): Record<string, unknown> {
  const targeting = cloneJsonObject(source) ?? {};
  delete targeting.age_range;
  const geo = typeof targeting.geo_locations === 'object' && targeting.geo_locations !== null
    ? targeting.geo_locations as Record<string, unknown>
    : {};
  targeting.geo_locations = { ...geo, countries: [country] };
  return targeting;
}
function cloneJsonObject<T extends Record<string, unknown>>(value: T | undefined): T | undefined {
  return value === undefined ? undefined : cloneJsonValue(value) as T;
}
function cloneJsonValue(value: unknown): unknown {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value)) as unknown;
}
function copyOptional<T extends object>(source: T, target: Record<string, unknown>, key: keyof T): void {
  if (source[key] !== undefined) target[String(key)] = source[key];
}
function removeEmptyPayloadValues(payload: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(payload).filter(([, value]) => value !== undefined && value !== null && value !== ''));
}
