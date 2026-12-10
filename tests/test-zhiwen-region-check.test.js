import { describe, expect, it } from 'vitest';
import regionCheck from './test-zhiwen-region-check.js';

const {
  compareRegionToCountry,
  pickRegionTextCandidate
} = regionCheck;

describe('zhiwen region check', () => {
  it('detects China as a mismatch when desired country is US', () => {
    const result = compareRegionToCountry('地区 包含：中国', 'US');

    expect(result.matches).toBe(false);
    expect(result.reason).toBe('missing-expected-country');
  });

  it('accepts a whole-country United States region for desired country US', () => {
    const result = compareRegionToCountry('地区 包含：美国', 'US');

    expect(result.matches).toBe(true);
    expect(result.reason).toBe('matched-country-only');
  });

  it('does not treat a US state as the same as whole-country US', () => {
    const result = compareRegionToCountry('地区 美国 加利福尼亚州', 'US');

    expect(result.matches).toBe(false);
    expect(result.reason).toBe('contains-extra-region-detail');
  });

  it('picks the concise region candidate from visible Ads Manager text', () => {
    const result = pickRegionTextCandidate([
      '广告组',
      '预算 1.00 USD',
      '地区 包含：中国',
      '开始时间 2026年6月21日'
    ]);

    expect(result).toBe('地区 包含：中国');
  });

  it('does not treat conversion event location as the targeting region', () => {
    const result = pickRegionTextCandidate([
      '转化发生位置',
      '网站',
      '成效目标'
    ]);

    expect(result).toBe('');
  });

  it('extracts the concise region snippet from a larger audience container', () => {
    const result = pickRegionTextCandidate([
      '控制选项 如果你有业务要求（例如位置或年龄限制），请使用控制选项。 未添加广告设置 地区 ​ 包含：美国 显示更多控制选项 建议受众 保存受众'
    ]);

    expect(result).toBe('地区 包含：美国');
  });
});
