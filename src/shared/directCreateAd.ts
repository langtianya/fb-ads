import type { AutomationConfig, CreateAdApiConfig, CreateAdApiCreativeMode, PlannedTask, ValidationError } from './types.js';
import { resolveAdsManagerRegionByChineseName, resolveAdsManagerRegionByCode } from './adsManagerRegions.js';
import { isAdsManagerCallToActionValue } from './adsManagerCallToActions.js';

export const DIRECT_PLACEMENTS = [
  'facebook/feed', 'facebook/story', 'facebook/facebook_reels', 'facebook/search',
  'instagram/stream', 'instagram/story', 'instagram/reels',
  'messenger/story', 'audience_network/classic', 'audience_network/rewarded_video'
] as const;

export function isFacebookPageVisit(values: Pick<AutomationConfig, 'createAdObjective' | 'createAdConversionLocation' | 'createAdPerformanceGoal'>): boolean {
  return values.createAdObjective === 'engagement'
    && values.createAdConversionLocation === 'instagram-or-facebook'
    && values.createAdPerformanceGoal === 'page-visits';
}

export function directCreateCountries(values: string[]): string[] {
  return [...new Set(values.map(value => {
    const region = resolveAdsManagerRegionByCode(value) ?? resolveAdsManagerRegionByChineseName(value);
    if (!region) throw new Error(`未收录地区：${value}，请填写支持的国家代码或中文名称`);
    return region.countryCode;
  }))];
}

export function readDirectCreativeKind(context: CreateAdApiConfig): CreateAdApiCreativeMode {
  const images = context.materials.some(item => item.kind === 'image');
  const videos = context.materials.some(item => item.kind === 'video');
  const media = images && videos ? 'mixed' : videos ? 'video' : 'image';
  return context.format === 'flexible' ? `flexible-${media}`
    : context.format === 'carousel' ? `${media}-carousel`
      : videos ? 'video' : 'image';
}

export function validateDirectCreateAd(values: AutomationConfig | PlannedTask, context: CreateAdApiConfig): ValidationError[] {
  const errors: ValidationError[] = [];
  const add = (field: ValidationError['field'], message: string) => errors.push({ field, message });
  const addWarning = (field: ValidationError['field'], message: string) => errors.push({ field, message, severity: 'warning' });
  if (!context.targetAccountId.trim()) add('createAdApi', 'API 创建需要选择目标广告账户');
  if (!context.targetPageId.trim()) add('createAdApi', 'API 创建需要选择目标 Page');
  if (!['single', 'carousel', 'flexible'].includes(context.format)) add('createAdApi', '请选择广告素材格式');
  if (!context.materials.length || context.materials.some(item => !item.id.trim() || !['image', 'video'].includes(item.kind))) add('createAdApi', '请选择所有目标素材');
  if (context.format === 'single' && context.materials.length !== 1) add('createAdApi', '单素材广告需要一张图片或一个视频');
  if (context.format === 'carousel' && (context.materials.length < 2 || context.materials.length > 10)) add('createAdApi', '轮播广告需要 2–10 个素材');
  if (context.format === 'flexible' && context.materials.length > 10) add('createAdApi', 'Flexible 广告最多选择 10 个素材');
  if (new Set(context.materials.map(item => `${item.kind}:${item.id.trim()}`)).size !== context.materials.length) add('createAdApi', '请勿重复选择同一素材');
  if (!['sales', 'engagement'].includes(values.createAdObjective)) add('createAdObjective', '请选择销量或互动');
  if (!['website', 'instagram-or-facebook'].includes(values.createAdConversionLocation)
    || values.createAdObjective === 'sales' && values.createAdConversionLocation !== 'website') add('createAdConversionLocation', '广告目标与转化位置不匹配');
  if (values.createAdConversionLocation === 'website' && !/^\d+$/.test(context.targetPixelId.trim())) add('createAdApi', '网站转化需要选择有效的目标 Pixel');
  if (!['page-visits', 'page-likes'].includes(values.createAdPerformanceGoal)) add('createAdPerformanceGoal', '请选择有效的成效目标');
  if (values.createAdObjective === 'engagement' && values.createAdConversionLocation === 'instagram-or-facebook') {
    const expectedCallToAction = values.createAdPerformanceGoal === 'page-likes' ? 'LIKE_PAGE' : 'VISIT_PROFILE';
    if (values.createAdCallToAction !== expectedCallToAction) add('createAdCallToAction', '当前成效目标需要匹配的行动号召');
  }
  if (values.createAdConversionLocation === 'website' && values.createAdSalesConversionEvent !== 'purchase') add('createAdSalesConversionEvent', '当前网站转化仅支持购物事件');
  if (context.materials.some(item => item.kind === 'video') && !values.createAdCallToAction) add('createAdCallToAction', '视频广告需要选择行动号召以设置目标网址');
  if (!isFacebookPageVisit(values)) {
    try {
      const url = new URL(values.createAdSalesWebsiteUrl);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error();
    } catch { addWarning('createAdSalesWebsiteUrl', '请填写有效的 HTTP(S) 目标网址'); }
  }
  for (const field of ['campaignName', 'adsetName', 'adName'] as const) {
    if (!values[field].trim()) add(field, '请填写广告系列、广告组和广告名称');
  }
  try {
    if (!directCreateCountries(values.createAdSalesRegion).length) add('createAdSalesRegion', '请填写投放地区');
  } catch (error) { add('createAdSalesRegion', (error as Error).message); }
  const min = Number(values.createAdSuggestedAudienceMinAge);
  const max = values.createAdSuggestedAudienceMaxAge === '65+' ? 65 : Number(values.createAdSuggestedAudienceMaxAge);
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 18 || max > 65 || min > max) add('createAdSuggestedAudienceMinAge', '年龄范围应为 18–65+，最低年龄不能超过最高年龄');
  if (!['all', 'men', 'women'].includes(values.createAdSuggestedAudienceGender)) add('createAdSuggestedAudienceGender', '请选择不限、男性或女性');
  if (values.createAdSuggestedAudienceDetailedTargeting.some(item => !/^\d+$/.test(item.id.trim()))) add('createAdSuggestedAudienceDetailedTargeting', '细分定位缺少有效 Meta ID，请查询并选择兴趣或移除无效项目');
  if (!['automatic', 'manual'].includes(values.createAdPlacementMode)) add('createAdPlacementMode', '请选择版位模式');
  if (values.createAdPlacementMode === 'manual') {
    const selected = values.createAdPlacementControls.filter(item => item.checked);
    if (!selected.length || selected.some(item => !(DIRECT_PLACEMENTS as readonly string[]).includes(item.id))) add('createAdPlacementControls', '请选择支持的手动版位');
  }
  if (values.createAdCallToAction && !isAdsManagerCallToActionValue(values.createAdCallToAction)) add('createAdCallToAction', '请选择支持的行动号召');
  if (!Number.isFinite(values.budget) || values.budget <= 0) add('budget', '预算必须大于 0');
  if (!['adset', 'campaign'].includes(values.budgetLevel)) add('budgetLevel', '请选择预算层级');
  return errors;
}

export function isBlockingValidationError(error: ValidationError): boolean {
  return error.severity !== 'warning';
}
