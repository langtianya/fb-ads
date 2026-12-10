import { describe, expect, it } from 'vitest';
import {
  formatCreateAdSuggestedAudienceDetailedTargeting,
  isValidCreateAdSuggestedAudience,
  normalizeCreateAdSuggestedAudienceDetailedTargeting,
  parseCreateAdSuggestedAudienceDetailedTargetingText,
  parseAdsManagerSuggestedAudienceGender,
  parseAdsManagerSuggestedAudienceMaxAge,
  parseAdsManagerSuggestedAudienceMinAge
} from './adsManagerSuggestedAudience.js';

describe('Ads Manager suggested audience definitions', () => {
  it('preserves recognized IDs after editing names and leaves new interests unresolved', () => {
    const known = ['热量', '胆固醇', '运动', '跑步', '服装'].map((name, index) => ({
      name, category: 'interest' as const, type: 'interests', id: String(6000 + index), uniqueId: `interests.${6000 + index}`
    }));
    expect(parseCreateAdSuggestedAudienceDetailedTargetingText('兴趣:热量;运动;跑步;服装', known))
      .toEqual(known.filter((item) => item.name !== '胆固醇'));
    expect(parseCreateAdSuggestedAudienceDetailedTargetingText(formatCreateAdSuggestedAudienceDetailedTargeting(known), known)).toEqual(known);
    expect(parseCreateAdSuggestedAudienceDetailedTargetingText('兴趣:新增;行为:跑步', known).map((item) => item.id)).toEqual(['', '']);
    expect(parseCreateAdSuggestedAudienceDetailedTargetingText('', known)).toEqual([]);
  });
  it('parses only supported Meta age and gender values', () => {
    expect(parseAdsManagerSuggestedAudienceMinAge('18')).toBe('18');
    expect(parseAdsManagerSuggestedAudienceMinAge('17')).toBeUndefined();
    expect(parseAdsManagerSuggestedAudienceMaxAge('65+')).toBe('65+');
    expect(parseAdsManagerSuggestedAudienceMaxAge('66')).toBeUndefined();
    expect(parseAdsManagerSuggestedAudienceGender('women')).toBe('women');
    expect(parseAdsManagerSuggestedAudienceGender('none')).toBe('none');
    expect(parseAdsManagerSuggestedAudienceGender('unknown')).toBeUndefined();
  });

  it('accepts a valid range and rejects reversed ages', () => {
    expect(isValidCreateAdSuggestedAudience({ minAge: '18', maxAge: '65+', gender: 'all', detailedTargeting: [] })).toBe(true);
    expect(isValidCreateAdSuggestedAudience({ minAge: '45', maxAge: '25', gender: 'men', detailedTargeting: [] })).toBe(false);
  });

  it('parses detailed targeting names with their Meta categories', () => {
    expect(parseCreateAdSuggestedAudienceDetailedTargetingText(
      '兴趣：热量、胆固醇（科学） 或跑步（体育运动）；行为：经常出差；人口统计数据：一个月后生日的用户的好友'
    )).toEqual([
      { name: '热量', category: 'interest', type: 'interests', id: '', uniqueId: '' },
      { name: '胆固醇', category: 'interest', type: 'interests', id: '', uniqueId: '' },
      { name: '跑步', category: 'interest', type: 'interests', id: '', uniqueId: '' },
      { name: '经常出差', category: 'behavior', type: 'behaviors', id: '', uniqueId: '' },
      { name: '一个月后生日的用户的好友', category: 'demographic', type: '', id: '', uniqueId: '' }
    ]);
  });

  it('parses names that inherit the preceding detailed-targeting category', () => {
    expect(parseCreateAdSuggestedAudienceDetailedTargetingText(
      '兴趣：热量；胆固醇；跑步；行为：经常出差'
    )).toEqual([
      { name: '热量', category: 'interest', type: 'interests', id: '', uniqueId: '' },
      { name: '胆固醇', category: 'interest', type: 'interests', id: '', uniqueId: '' },
      { name: '跑步', category: 'interest', type: 'interests', id: '', uniqueId: '' },
      { name: '经常出差', category: 'behavior', type: 'behaviors', id: '', uniqueId: '' }
    ]);
  });

  it('normalizes and formats bottom identifiers without duplicate targets', () => {
    const targets = normalizeCreateAdSuggestedAudienceDetailedTargeting([
      { name: '胆固醇（科学）', category: 'interest', type: '', id: '', uniqueId: 'interests.6003251661486' },
      { name: '胆固醇', category: 'interest', type: 'interests', id: '6003251661486', uniqueId: '' }
    ]);

    expect(targets).toEqual([
      {
        name: '胆固醇',
        category: 'interest',
        type: 'interests',
        id: '6003251661486',
        uniqueId: 'interests.6003251661486'
      }
    ]);
    expect(formatCreateAdSuggestedAudienceDetailedTargeting(targets)).toBe('兴趣：胆固醇');
  });

  it('formats each detailed-targeting category prefix only once', () => {
    expect(formatCreateAdSuggestedAudienceDetailedTargeting([
      { name: '热量', category: 'interest', type: 'interests', id: '1', uniqueId: 'interests.1' },
      { name: '胆固醇', category: 'interest', type: 'interests', id: '2', uniqueId: 'interests.2' },
      { name: '跑步', category: 'interest', type: 'interests', id: '3', uniqueId: 'interests.3' },
      { name: '经常出差', category: 'behavior', type: 'behaviors', id: '4', uniqueId: 'behaviors.4' }
    ])).toBe('兴趣：热量；胆固醇；跑步；行为：经常出差');
  });
});
