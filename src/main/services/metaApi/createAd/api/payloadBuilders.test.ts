import { describe, it, expect } from 'vitest';
import { scenario } from '../../../../../../tests/createAdFixtures.js';
import { campaignRequest, adSetRequest, buildCreateAdTargeting, buildCreateAdApiStorySpec, flexibleAdRequest } from './payloadBuilders.js';
import type { CreateAdCreative } from './types.js';

describe('direct create payloads', () => {
  it.each(['LEARN_MORE', 'LIKE_PAGE', ''] as const)('blocks a mismatched Page-visit CTA: %s', cta => {
    const task = scenario().task();
    task.createAdCallToAction = cta;
    expect(() => buildCreateAdApiStorySpec({ kind: 'image', mediaKind: 'image', materials: [{ id: 'img', kind: 'image', name: '' }] }, task))
      .toThrow('主页访问需要 VISIT_PROFILE');
  });
  it.each(['image', 'video', 'carousel', 'flexible'] as const)('rejects an unsupported CTA before building %s requests', kind => {
    const task = scenario().task();
    Object.assign(task, { createAdCallToAction: 'VISIT_PAGES_FEED' });
    const creative: CreateAdCreative = { kind, mediaKind: 'image', materials: [{ id: 'img', kind: 'image', name: 'Image' }] };
    expect(() => kind === 'flexible'
      ? flexibleAdRequest('adset', creative, task)
      : buildCreateAdApiStorySpec(creative, task)).toThrow('请选择支持的行动号召');
  });
  it('rejects empty names instead of removing the required request field', () => {
    const task = scenario().task();
    task.campaignName = '';
    expect(() => campaignRequest(task)).toThrow('名称');
    task.adsetName = ' \t ';
    expect(() => adSetRequest('campaign', task)).toThrow('名称');
  });
  it('submits edited countries, ages and gender without inheriting targeting', () => {
    const task = scenario().task();
    Object.assign(task, { createAdSalesRegion: ['加拿大', 'US'], createAdSuggestedAudienceMinAge: '25',
      createAdSuggestedAudienceMaxAge: '45', createAdSuggestedAudienceGender: 'women',
      createAdSuggestedAudienceDetailedTargeting: [{ id: '123', name: 'Running', type: 'interests' }] });
    expect(buildCreateAdTargeting(task)).toEqual({
      geo_locations: { countries: ['CA', 'US'], location_types: ['home', 'recent'] }, age_min: 25, age_max: 45, genders: [2],
      age_range: [25, 45], targeting_automation: { advantage_audience: 1, individual_setting: { age: 1, gender: 1 } },
      flexible_spec: [{ interests: [{ id: '123', name: 'Running' }] }]
    });
    task.createAdSuggestedAudienceGender = 'all';
    task.createAdSuggestedAudienceDetailedTargeting = [];
    expect(buildCreateAdTargeting(task)).not.toHaveProperty('genders');
    expect(buildCreateAdTargeting(task)).not.toHaveProperty('flexible_spec');
  });
  it('builds manual placements only from selected controls', () => {
    const task = scenario().task();
    task.createAdPlacementMode = 'manual';
    task.createAdPlacementControls = [
      { id: 'facebook/feed', label: '', group: '', checked: true },
      { id: 'instagram/story', label: '', group: '', checked: false }
    ];
    expect(buildCreateAdTargeting(task)).toMatchObject({ publisher_platforms: ['facebook'], facebook_positions: ['feed'] });
    expect(buildCreateAdTargeting(task)).not.toHaveProperty('instagram_positions');
  });
  it.each(['campaign', 'adset'] as const)('uses entered daily budget at %s level', level => {
    const task = scenario().task();
    task.createAdObjective = 'sales'; task.createAdConversionLocation = 'website';
    task.budgetLevel = level; task.budget = 23.45;
    expect(campaignRequest(task).payload.daily_budget).toBe(level === 'campaign' ? '2345' : undefined);
    expect(adSetRequest('new-campaign', task).payload.daily_budget).toBe(level === 'adset' ? '2345' : undefined);
    expect(adSetRequest('new-campaign', task).payload).toMatchObject({
      optimization_goal: 'OFFSITE_CONVERSIONS', destination_type: 'WEBSITE', promoted_object: { pixel_id: '333', custom_event_type: 'PURCHASE' }
    });
  });
  it('creates Page-visit engagement without pixel fields', () => {
    const task = scenario().task();
    task.createAdObjective = 'engagement'; task.createAdConversionLocation = 'instagram-or-facebook';
    expect(campaignRequest(task).payload.objective).toBe('OUTCOME_ENGAGEMENT');
    expect(campaignRequest(task).payload.buying_type).toBe('AUCTION');
    expect(adSetRequest('campaign', task).payload).toMatchObject({ optimization_goal: 'PROFILE_AND_PAGE_ENGAGEMENT', destination_type: 'FACEBOOK_PAGE', promoted_object: { page_id: 'page', smart_pse_enabled: false } });
    expect(buildCreateAdTargeting(task)).not.toHaveProperty('publisher_platforms');
  });
  it('uses Page Likes optimization when selected', () => {
    const task = scenario().task();
    task.createAdObjective = 'engagement';
    task.createAdConversionLocation = 'instagram-or-facebook';
    task.createAdPerformanceGoal = 'page-likes';
    expect(adSetRequest('campaign', task).payload).toMatchObject({ optimization_goal: 'PAGE_LIKES', destination_type: 'ON_PAGE', promoted_object: { page_id: 'page' } });
    expect(buildCreateAdTargeting(task)).not.toHaveProperty('targeting_automation');
    expect(adSetRequest('campaign', task).payload.promoted_object).not.toHaveProperty('smart_pse_enabled');
  });
  it.each(['image', 'video', 'carousel', 'flexible'] as const)('uses current text and URL throughout %s', kind => {
    const task = scenario().task();
    task.createAdConversionLocation = 'website'; task.createAdCallToAction = 'LEARN_MORE';
    task.createAdPrimaryText = 'New primary'; task.createAdHeadline = 'New title'; task.createAdDescription = 'New description';
    const creative: CreateAdCreative = { kind, mediaKind: 'mixed', materials: [
      { id: 'target-image', kind: 'image', name: 'Image' }, { id: 'target-video', kind: 'video', name: 'Video', pictureUrl: 'https://target.example/cover' }
    ] };
    if (kind === 'video') creative.materials.shift();
    const payload = kind === 'flexible' ? flexibleAdRequest('adset', creative, task).payload : buildCreateAdApiStorySpec(creative, task);
    const serialized = JSON.stringify(payload);
    expect(serialized).toContain('New primary'); expect(serialized).toContain('New title'); expect(serialized).toContain('New description');
    expect(serialized).toContain('https://new.example/landing');
    const links: string[] = [];
    function collect(value: unknown) {
      if (!value || typeof value !== 'object') return;
      for (const [key, entry] of Object.entries(value)) {
        if (key === 'link' || key === 'website_url') links.push(String(entry));
        else collect(entry);
      }
    }
    collect(payload);
    expect(links.length).toBeGreaterThan(0);
    expect(new Set(links)).toEqual(new Set(['https://new.example/landing']));
    if (kind === 'carousel') expect(links).toHaveLength(6);
  });
  it.each(['image', 'video', 'carousel', 'flexible'] as const)('uses the manual Page CTA and ignores a leftover website URL throughout %s', kind => {
    const task = scenario().task();
    task.createAdObjective = 'engagement'; task.createAdConversionLocation = 'instagram-or-facebook';
    task.createAdSalesWebsiteUrl = 'https://stale.example'; task.createAdCallToAction = 'VISIT_PROFILE';
    const creative: CreateAdCreative = { kind, mediaKind: kind === 'video' ? 'video' : 'image', materials: [
      { id: 'asset', kind: kind === 'video' ? 'video' : 'image', name: 'Asset' }
    ] };
    const spec = kind === 'flexible' ? flexibleAdRequest('adset', creative, task).payload : buildCreateAdApiStorySpec(creative, task);
    expect(JSON.stringify(spec)).not.toContain('instagram_user_id');
    const ctas: unknown[] = [];
    function collect(value: unknown) {
      if (!value || typeof value !== 'object') return;
      for (const [key, entry] of Object.entries(value)) {
        if (key === 'call_to_action') ctas.push(entry);
        else collect(entry);
      }
    }
    collect(spec);
    expect(ctas).toHaveLength(kind === 'carousel' || kind === 'flexible' ? 2 : 1);
    for (const cta of ctas) expect(cta).toEqual({ type: 'VISIT_PROFILE', value: { link: 'https://www.facebook.com/page' } });
    expect(JSON.stringify(spec)).not.toContain('stale.example');
  });
});
