import { describe, it, expect } from 'vitest';
import { defaultAutomationConfig } from './defaultConfig.js';
import { readDirectCreativeKind, validateDirectCreateAd } from './directCreateAd.js';

function config() {
  const value = defaultAutomationConfig();
  Object.assign(value, { campaignName: 'Campaign', adsetName: 'Ad set', adName: 'Ad',
    createAdSalesWebsiteUrl: 'https://example.com', createAdSalesRegion: ['US'] });
  value.createAdApi = { targetAccountId: 'act_1', targetPageId: '222', targetPixelId: '333',
    format: 'single', materials: [{ id: 'hash', kind: 'image' }] };
  return value;
}
describe('direct creation validation', () => {
  it('rejects the unsupported Page CTA from persisted configuration', () => {
    const value = config();
    Object.assign(value, { createAdCallToAction: 'VISIT_PAGES_FEED' });
    expect(validateDirectCreateAd(value, value.createAdApi)).toContainEqual({
      field: 'createAdCallToAction', message: '请选择支持的行动号召'
    });
  });
  it('accepts only target configuration with no source identifiers', () => {
    const value = config();
    expect(validateDirectCreateAd(value, value.createAdApi)).toEqual([]);
    expect(readDirectCreativeKind(value.createAdApi)).toBe('image');
  });
  it('uses the Page destination without URL warnings but blocks missing names', () => {
    const value = config();
    value.createAdSalesWebsiteUrl = '';
    value.campaignName = '';
    value.adsetName = '';
    value.adName = '';
    expect(validateDirectCreateAd(value, value.createAdApi)).toEqual([
      { field: 'campaignName', message: '请填写广告系列、广告组和广告名称' },
      { field: 'adsetName', message: '请填写广告系列、广告组和广告名称' },
      { field: 'adName', message: '请填写广告系列、广告组和广告名称' }
    ]);
  });
  it.each(['empty', 'single-count', 'carousel-count', 'duplicate', 'url', 'age', 'region', 'pixel', 'interest', 'placement', 'name', 'budget'])('rejects invalid %s before preview', problem => {
    const value = config();
    if (problem === 'empty') value.createAdApi.materials = [];
    if (problem === 'single-count') value.createAdApi.materials.push({ kind: 'video', id: 'video' });
    if (problem === 'carousel-count') value.createAdApi.format = 'carousel';
    if (problem === 'duplicate') { value.createAdApi.format = 'carousel'; value.createAdApi.materials.push({ kind: 'image', id: 'hash' }); }
    if (problem === 'url') { value.createAdConversionLocation = 'website'; value.createAdSalesWebsiteUrl = 'javascript:alert(1)'; }
    if (problem === 'age') { value.createAdSuggestedAudienceMinAge = '50'; value.createAdSuggestedAudienceMaxAge = '25'; }
    if (problem === 'region') value.createAdSalesRegion = ['invalid'];
    if (problem === 'pixel') {
      value.createAdObjective = 'sales'; value.createAdConversionLocation = 'website';
      value.createAdApi.targetPixelId = '';
    }
    if (problem === 'interest') value.createAdSuggestedAudienceDetailedTargeting = [{ id: '', name: 'Run', category: 'interest', type: 'interests', uniqueId: 'invalid' }];
    if (problem === 'placement') value.createAdPlacementMode = 'manual';
    if (problem === 'name') value.campaignName = '';
    if (problem === 'budget') value.budget = -1;
    expect(validateDirectCreateAd(value, value.createAdApi).length).toBeGreaterThan(0);
  });
  it('derives mixed and video formats from selected target assets', () => {
    const value = config();
    value.createAdApi.materials = [{ id: 'video', kind: 'video' }];
    expect(readDirectCreativeKind(value.createAdApi)).toBe('video');
    value.createAdApi.format = 'flexible';
    expect(readDirectCreativeKind(value.createAdApi)).toBe('flexible-video');
    value.createAdApi.materials.push({ id: 'hash', kind: 'image' });
    expect(readDirectCreativeKind(value.createAdApi)).toBe('flexible-mixed');
    value.createAdApi.format = 'carousel';
    expect(readDirectCreativeKind(value.createAdApi)).toBe('mixed-carousel');
  });
});
