import type { SourceType } from './types.js';

type ObjectLevel = SourceType | 'ad';

export function formatObjectLevelLabel(level: ObjectLevel | ''): string {
  if (level === 'campaign') {
    return '广告系列';
  }

  if (level === 'adset') {
    return '广告组';
  }

  if (level === 'ad') {
    return '广告';
  }

  return '投放对象';
}

export function formatSourceTypeLabel(sourceType: SourceType): string {
  return formatObjectLevelLabel(sourceType);
}
