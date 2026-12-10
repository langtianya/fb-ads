import { describe, expect, it } from 'vitest';
import {
  ADS_MANAGER_CALL_TO_ACTION_DEFINITIONS,
  formatAdsManagerCallToActionLabel,
  isAdsManagerCallToActionValue
} from './adsManagerCallToActions.js';

describe('Ads Manager call-to-action definitions', () => {
  it('keeps Facebook enum values separate from Chinese display labels', () => {
    expect(ADS_MANAGER_CALL_TO_ACTION_DEFINITIONS).toEqual(expect.arrayContaining([
      { value: 'SEE_DETAILS', label: '查看详情' },
      { value: 'LEARN_MORE', label: '详细了解' },
      { value: 'VISIT_PROFILE', label: '访问 Facebook 公共主页' },
      { value: 'LIKE_PAGE', label: '赞公共主页' },
      { value: '_NULL_', label: '无按钮' }
    ]));
  });

  it('accepts only confirmed Facebook CTA enum values', () => {
    expect(isAdsManagerCallToActionValue('SEE_DETAILS')).toBe(true);
    expect(isAdsManagerCallToActionValue('LEARN_MORE')).toBe(true);
    expect(isAdsManagerCallToActionValue('VISIT_PROFILE')).toBe(true);
    expect(isAdsManagerCallToActionValue('VISIT_PAGES_FEED')).toBe(false);
    expect(isAdsManagerCallToActionValue('LIKE_PAGE')).toBe(true);
    expect(isAdsManagerCallToActionValue('_NULL_')).toBe(true);
    expect(isAdsManagerCallToActionValue('查看详情')).toBe(false);
    expect(isAdsManagerCallToActionValue('UNKNOWN_CTA')).toBe(false);
  });

  it('formats known enums for the Chinese UI without changing unknown values', () => {
    expect(formatAdsManagerCallToActionLabel('SEE_DETAILS')).toBe('查看详情');
    expect(formatAdsManagerCallToActionLabel('UNKNOWN_CTA')).toBe('UNKNOWN_CTA');
  });
});
