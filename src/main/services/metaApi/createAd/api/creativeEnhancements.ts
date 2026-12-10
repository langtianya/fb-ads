import type { PlannedTask } from '../../../../../shared/types.js';
import type { CreateAdCreative } from './types.js';

// Fields verified against facebook-nodejs-business-sdk v25.0.0 AdCreativeFeaturesSpec.
// This is an explicit supported subset, not a promise to enable every Ads Manager toggle.
export function buildCreateAdEnhancements(
  source: Pick<CreateAdCreative, 'kind' | 'mediaKind'>,
  task: Pick<PlannedTask, 'enableRequiredCreativeEnhancements' | 'enableAdvancedCreativeEnhancements'>
) {
  const features: Record<string, { enroll_status: 'OPT_IN' | 'OPT_OUT' }> = {};
  const add = (names: string[], enabled: boolean) => {
    for (const name of names) features[name] = { enroll_status: enabled ? 'OPT_IN' : 'OPT_OUT' };
  };
  add(['inline_comment', 'enhance_cta'], task.enableRequiredCreativeEnhancements);
  add(['text_optimizations'], task.enableAdvancedCreativeEnhancements);
  const media = source.kind === 'image' || source.kind === 'video' ? source.kind : source.mediaKind;
  if (media === 'image' || media === 'mixed') {
    add([
      'image_touchups', 'image_uncrop', 'add_text_overlay',
      'image_animation', 'media_liquidity_animated_image'
    ], task.enableAdvancedCreativeEnhancements);
    add(['image_brightness_and_contrast'], task.enableRequiredCreativeEnhancements);
    // Same-ad public API diff after enabling all image enhancements in Ads Manager.
    // Readback is not a writable-field contract: standard_enhancements is rejected
    // by v25.0 (100/3858504), including when explicitly opted out. Never send it.
    // Remaining fields still need live creation verification; UI mapping is not one-to-one.
    // Only opt in the bundle when both groups are requested: aggregate fields can
    // otherwise override an explicitly disabled group.
    if (media === 'image') {
      // After only enabling music and publishing, the same ad returned this
      // aggregate as OPT_OUT while individual enhancements remained OPT_IN.
      // Match that observed configuration; causality still needs a new-ad check.
      add(['advantage_plus_creative'], false);
      add([
        'cv_transformation', 'image_templates',
        'show_destination_blurbs'
      ], task.enableRequiredCreativeEnhancements && task.enableAdvancedCreativeEnhancements);
    }
  }
  if (media === 'video' || media === 'mixed') {
    add(['video_auto_crop'], task.enableAdvancedCreativeEnhancements);
    add(['video_filtering'], task.enableRequiredCreativeEnhancements);
  }
  return { creative_features_spec: features };
}

export function createAdEnhancementCoverageNotes(
  task: Pick<PlannedTask, 'enableRequiredCreativeEnhancements' | 'enableAdvancedCreativeEnhancements'>
): string[] {
  return task.enableRequiredCreativeEnhancements || task.enableAdvancedCreativeEnhancements
    ? ['API 回传仅确认增强配置，不代表后台全部开启。含图片素材通过 asset_feed_spec.audios 请求音乐自动选曲，不再以 audio 报名状态判断音乐开启；未返回音乐配置时标记未确认。实际后台状态仍需核验，不提交 standard_enhancements。']
    : [];
}

// Music is an exception to creative_features_spec in Meta's Advantage+ guide.
export function buildCreateAdMusic(
  source: Pick<CreateAdCreative, 'kind' | 'mediaKind'>,
  task: Pick<PlannedTask, 'enableAdvancedCreativeEnhancements'>
): { audios: Array<{ type: 'random' }> } | undefined {
  const media = source.kind === 'image' || source.kind === 'video' ? source.kind : source.mediaKind;
  if (media !== 'image' && media !== 'mixed') return undefined;
  return { audios: task.enableAdvancedCreativeEnhancements ? [{ type: 'random' }] : [] };
}

export interface CreateAdEnhancementVerification {
  confirmed: string[];
  unconfirmed: string[];
  actualStatuses: Record<string, string>;
  // Public enrollment fields do not establish Ads Manager toggle state.
  uiStatus: 'not-verified';
  error?: string;
}

export function compareCreateAdEnhancements(
  expected: ReturnType<typeof buildCreateAdEnhancements>,
  actual: unknown,
  expectedMusic?: ReturnType<typeof buildCreateAdMusic>,
  actualAssetFeed?: unknown
): CreateAdEnhancementVerification {
  const spec = actual && typeof actual === 'object'
    ? (actual as Record<string, unknown>).creative_features_spec : undefined;
  const features = spec && typeof spec === 'object' ? spec as Record<string, unknown> : {};
  const confirmed: string[] = [];
  const unconfirmed: string[] = [];
  const actualStatuses: Record<string, string> = {};
  for (const [name, feature] of Object.entries(features)) {
    const status = feature && typeof feature === 'object'
      ? (feature as Record<string, unknown>).enroll_status : undefined;
    if (typeof status === 'string') actualStatuses[name] = status;
  }
  for (const [name, desired] of Object.entries(expected.creative_features_spec)) {
    const feature = features[name];
    const status = feature && typeof feature === 'object' ? (feature as Record<string, unknown>).enroll_status : undefined;
    (status === desired.enroll_status ? confirmed : unconfirmed).push(`${name}=${desired.enroll_status}`);
  }
  if (expectedMusic) {
    const audios = actualAssetFeed && typeof actualAssetFeed === 'object'
      ? (actualAssetFeed as Record<string, unknown>).audios : undefined;
    const enabled = expectedMusic.audios.length > 0;
    // When music is disabled Meta may omit asset_feed_spec.audios entirely.
    // Omission is equivalent to an empty list for an explicit opt-out; only
    // an actual random audio entry contradicts the disabled setting.
    const matches = enabled
      ? Array.isArray(audios) && audios.some((audio) => audio && typeof audio === 'object' && audio.type === 'random')
      : audios === undefined || (Array.isArray(audios) && audios.length === 0);
    actualStatuses['asset_feed_spec.audios'] = Array.isArray(audios)
      ? audios.length === 0 ? 'EMPTY' : matches && enabled ? 'RANDOM' : 'OTHER'
      : 'NOT_RETURNED';
    (matches ? confirmed : unconfirmed).push(`asset_feed_spec.audios=${enabled ? 'random' : 'empty'}`);
  }
  return { confirmed, unconfirmed, actualStatuses, uiStatus: 'not-verified' };
}
