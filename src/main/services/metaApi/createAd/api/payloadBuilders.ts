import type { PlannedTask } from '../../../../../shared/types.js';
import { directCreateCountries, isFacebookPageVisit } from '../../../../../shared/directCreateAd.js';
import { isAdsManagerCallToActionValue } from '../../../../../shared/adsManagerCallToActions.js';
import { MetaApiError } from '../../metaApiErrors.js';
import type { CreateAdCreative } from './types.js';
import { buildCreateAdEnhancements, buildCreateAdMusic } from './creativeEnhancements.js';

function context(task: PlannedTask) {
  if (task.createAdContext.type !== 'api') throw new MetaApiError('任务缺少 API 创建上下文');
  return task.createAdContext;
}
function status(task: PlannedTask) { return task.initialStatus === 'ACTIVE' ? 'ACTIVE' : 'PAUSED'; }
function post(url: string, payload: Record<string, unknown>) {
  if (typeof payload.name !== 'string' || !payload.name.trim()) throw new MetaApiError('请填写广告系列、广告组和广告名称');
  return { method: 'POST' as const, url, payload: compact(payload) };
}
function budget(task: PlannedTask) {
  if (!Number.isFinite(task.budget) || task.budget <= 0) throw new MetaApiError('预算必须大于 0');
  return String(Math.round(task.budget * 100));
}

export function campaignRequest(task: PlannedTask) {
  return post(`${task.accountId}/campaigns`, {
    name: task.campaignName,
    objective: task.createAdObjective === 'sales' ? 'OUTCOME_SALES' : 'OUTCOME_ENGAGEMENT',
    buying_type: 'AUCTION',
    special_ad_categories: [],
    bid_strategy: task.budgetLevel === 'campaign' ? 'LOWEST_COST_WITHOUT_CAP' : undefined,
    daily_budget: task.budgetLevel === 'campaign' ? budget(task) : undefined,
    is_adset_budget_sharing_enabled: task.budgetLevel === 'adset' ? false : undefined,
    // An ACTIVE campaign is enabled only after its ad set, creative, and ad
    // have all been created successfully by CreateAdApiService.
    status: 'PAUSED'
  });
}

export function adSetRequest(campaignId: string, task: PlannedTask) {
  const api = context(task);
  const website = task.createAdConversionLocation === 'website';
  return post(`${task.accountId}/adsets`, {
    name: task.adsetName, campaign_id: campaignId, billing_event: 'IMPRESSIONS',
    // Page visits follow the manually created ad verified through Graph API.
    optimization_goal: website ? 'OFFSITE_CONVERSIONS' : task.createAdPerformanceGoal === 'page-likes' ? 'PAGE_LIKES' : 'PROFILE_AND_PAGE_ENGAGEMENT',
    destination_type: website ? 'WEBSITE' : task.createAdPerformanceGoal === 'page-likes' ? 'ON_PAGE' : 'FACEBOOK_PAGE',
    promoted_object: website ? { pixel_id: api.targetPixelId, custom_event_type: 'PURCHASE' }
      : { page_id: api.targetPageId, ...(isFacebookPageVisit(task) ? { smart_pse_enabled: false } : {}) },
    bid_strategy: task.budgetLevel === 'adset' ? 'LOWEST_COST_WITHOUT_CAP' : undefined,
    daily_budget: task.budgetLevel === 'adset' ? budget(task) : undefined,
    targeting: buildCreateAdTargeting(task), start_time: task.scheduledStartTime, status: status(task)
  });
}

export function buildCreateAdTargeting(task: PlannedTask): Record<string, unknown> {
  const targeting: Record<string, unknown> = {
    geo_locations: { countries: directCreateCountries(task.createAdSalesRegion) },
    age_min: Number(task.createAdSuggestedAudienceMinAge),
    age_max: task.createAdSuggestedAudienceMaxAge === '65+' ? 65 : Number(task.createAdSuggestedAudienceMaxAge),
    ...(task.createAdSuggestedAudienceGender === 'all' ? {} : { genders: [task.createAdSuggestedAudienceGender === 'men' ? 1 : 2] })
  };
  if (isFacebookPageVisit(task)) {
    targeting.geo_locations = { countries: directCreateCountries(task.createAdSalesRegion), location_types: ['home', 'recent'] };
    targeting.age_range = [targeting.age_min, targeting.age_max];
    targeting.targeting_automation = { advantage_audience: 1, individual_setting: { age: 1, gender: 1 } };
  }
  const groups: Record<string, Array<{ id: string; name: string }>> = {};
  for (const item of task.createAdSuggestedAudienceDetailedTargeting) {
    (groups[item.type] ??= []).push({ id: item.id.trim(), name: item.name.trim() });
  }
  if (Object.keys(groups).length) targeting.flexible_spec = [groups];
  if (task.createAdPlacementMode === 'manual') {
    const platforms = new Set<string>();
    for (const item of task.createAdPlacementControls.filter(item => item.checked)) {
      const [platform, position] = item.id.split('/');
      platforms.add(platform!);
      const key = `${platform}_positions`;
      ((targeting[key] ??= []) as string[]).push(position!);
    }
    targeting.publisher_platforms = [...platforms];
  }
  return targeting;
}

function creativeLink(task: PlannedTask): string {
  if (isFacebookPageVisit(task)) return `https://www.facebook.com/${context(task).targetPageId}`;
  return task.createAdSalesWebsiteUrl.trim() || `https://www.facebook.com/${context(task).targetPageId}`;
}

function callToAction(task: PlannedTask) {
  if (task.createAdCallToAction && !isAdsManagerCallToActionValue(task.createAdCallToAction)) throw new MetaApiError('请选择支持的行动号召');
  if (isFacebookPageVisit(task) && task.createAdCallToAction !== 'VISIT_PROFILE') throw new MetaApiError('主页访问需要 VISIT_PROFILE 行动号召');
  if (!task.createAdCallToAction) return undefined;
  // Meta rejects an empty CTA link (subcode 2061015). Page engagement ads have
  // no website URL, so fall back to the promoted Page URL.
  const link = creativeLink(task);
  return { type: task.createAdCallToAction, value: { link } };
}

export function buildCreateAdApiStorySpec(creative: CreateAdCreative, task: PlannedTask): Record<string, unknown> {
  const page_id = context(task).targetPageId;
  // link_data.link is required by Meta (subcode 2061015); engagement ads without
  // a website URL fall back to the promoted Page URL.
  const link = creativeLink(task);
  const message = task.createAdPrimaryText.trim();
  const common = { link, name: task.createAdHeadline.trim(), description: task.createAdDescription.trim(), call_to_action: callToAction(task) };
  const first = creative.materials[0]!;
  if (creative.kind === 'video') return { page_id, video_data: compact({
    video_id: first.id, image_url: first.pictureUrl, message,
    title: task.createAdHeadline.trim(), link_description: task.createAdDescription.trim(),
    call_to_action: callToAction(task)
  }) };
  if (creative.kind === 'carousel') return { page_id, link_data: compact({
    ...common, message, multi_share_optimized: false, multi_share_end_card: false,
    child_attachments: creative.materials.map(item => compact({
      ...common, ...(item.kind === 'image' ? { image_hash: item.id } : { video_id: item.id, picture: item.pictureUrl })
    }))
  }) };
  if (creative.kind === 'flexible') throw new MetaApiError('Flexible 必须使用广告级素材组');
  return { page_id, link_data: compact({ ...common, message, image_hash: first.id }) };
}

export function creativeRequest(story: Record<string, unknown>, task: PlannedTask, creative: CreateAdCreative) {
  return post(`${task.accountId}/adcreatives`, {
    name: task.adName, object_story_spec: story,
    degrees_of_freedom_spec: buildCreateAdEnhancements(creative, task),
    asset_feed_spec: buildCreateAdMusic(creative, task)
  });
}

export function flexibleAdRequest(adsetId: string, creative: CreateAdCreative, task: PlannedTask) {
  const images = creative.materials.filter(item => item.kind === 'image').map(item => ({ hash: item.id }));
  const videos = creative.materials.filter(item => item.kind === 'video').map(item => ({ video_id: item.id }));
  const link = creativeLink(task);
  const texts = [
    { text: task.createAdPrimaryText.trim(), text_type: 'PRIMARY_TEXT' },
    { text: task.createAdHeadline.trim(), text_type: 'HEADLINE' },
    { text: task.createAdDescription.trim(), text_type: 'DESCRIPTION' }
  ].filter(item => item.text);
  const first = creative.materials[0]!;
  const story = buildCreateAdApiStorySpec({ ...creative, kind: first.kind, materials: [first] }, task);
  return post(`${task.accountId}/ads`, {
    name: task.adName, adset_id: adsetId, status: status(task),
    creative: creativeRequest(story, task, creative).payload,
    creative_asset_groups_spec: { groups: [compact({
      images: images.length ? images : undefined, videos: videos.length ? videos : undefined,
      texts: texts.length ? texts : undefined,
      link_urls: [{ website_url: link }], call_to_action: callToAction(task)
    })] }
  });
}
export function adRequest(adsetId: string, creativeId: string, task: PlannedTask) {
  return post(`${task.accountId}/ads`, { name: task.adName, adset_id: adsetId, creative: { creative_id: creativeId }, status: status(task) });
}
function compact(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== null && item !== ''));
}
