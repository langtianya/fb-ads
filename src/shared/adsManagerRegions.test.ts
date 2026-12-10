import { describe, expect, it } from 'vitest';
import {
  mapAdsManagerRegionCodesToChineseNames,
  resolveAdsManagerRegionByChineseName,
  resolveAdsManagerRegionByCode
} from './adsManagerRegions.js';

describe('Ads Manager region definitions', () => {
  it('maps recognized country codes to ordered Chinese names', () => {
    expect(mapAdsManagerRegionCodesToChineseNames(['US', 'CA', 'UM', 'FR', 'DE'])).toEqual([
      '美国',
      '加拿大',
      '美国本土外小岛屿',
      '法国',
      '德国'
    ]);
  });

  it('uses Chinese names for US and UM searches', () => {
    expect(resolveAdsManagerRegionByCode('US')).toMatchObject({
      countryCode: 'US',
      chineseName: '美国',
      searchQuery: '美国'
    });
    expect(resolveAdsManagerRegionByCode('UM')).toMatchObject({
      countryCode: 'UM',
      chineseName: '美国本土外小岛屿',
      searchQuery: '美国本土外小岛屿'
    });
  });

  it('resolves only supported Chinese region names', () => {
    expect(resolveAdsManagerRegionByChineseName(' 加拿大 ')?.countryCode).toBe('CA');
    expect(resolveAdsManagerRegionByChineseName('CA')).toBeUndefined();
    expect(resolveAdsManagerRegionByChineseName('Canada')).toBeUndefined();
  });

  it('reports every unmapped country code without returning a partial result', () => {
    expect(() => mapAdsManagerRegionCodesToChineseNames(['US', 'XX', 'XX', 'YY'])).toThrow(
      '未收录地区代码：XX、YY'
    );
  });
});
