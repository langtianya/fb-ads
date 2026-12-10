export const ADS_MANAGER_SUGGESTED_AUDIENCE_MIN_AGES = [
  '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29',
  '30', '31', '32', '33', '34', '35', '36', '37', '38', '39', '40', '41',
  '42', '43', '44', '45', '46', '47', '48', '49', '50', '51', '52', '53',
  '54', '55', '56', '57', '58', '59', '60', '61', '62', '63', '64', '65'
] as const;

export const ADS_MANAGER_SUGGESTED_AUDIENCE_MAX_AGES = [
  '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29',
  '30', '31', '32', '33', '34', '35', '36', '37', '38', '39', '40', '41',
  '42', '43', '44', '45', '46', '47', '48', '49', '50', '51', '52', '53',
  '54', '55', '56', '57', '58', '59', '60', '61', '62', '63', '64', '65+'
] as const;

export const ADS_MANAGER_SUGGESTED_AUDIENCE_GENDERS = ['all', 'men', 'women', 'none'] as const;

export type AdsManagerSuggestedAudienceMinAge =
  (typeof ADS_MANAGER_SUGGESTED_AUDIENCE_MIN_AGES)[number];
export type AdsManagerSuggestedAudienceMaxAge =
  (typeof ADS_MANAGER_SUGGESTED_AUDIENCE_MAX_AGES)[number];
export type AdsManagerSuggestedAudienceGender =
  (typeof ADS_MANAGER_SUGGESTED_AUDIENCE_GENDERS)[number];

export type AdsManagerDetailedTargetingCategory = 'interest' | 'behavior' | 'demographic';

export interface AdsManagerDetailedTargetingTarget {
  name: string;
  category: AdsManagerDetailedTargetingCategory;
  type: string;
  id: string;
  uniqueId: string;
}

export interface CreateAdSuggestedAudience {
  minAge: AdsManagerSuggestedAudienceMinAge;
  maxAge: AdsManagerSuggestedAudienceMaxAge;
  gender: AdsManagerSuggestedAudienceGender;
  detailedTargeting: AdsManagerDetailedTargetingTarget[];
}

export function parseAdsManagerSuggestedAudienceMinAge(
  value: string | undefined | null
): AdsManagerSuggestedAudienceMinAge | undefined {
  return parseAudienceValue(value, ADS_MANAGER_SUGGESTED_AUDIENCE_MIN_AGES);
}

export function parseAdsManagerSuggestedAudienceMaxAge(
  value: string | undefined | null
): AdsManagerSuggestedAudienceMaxAge | undefined {
  return parseAudienceValue(value, ADS_MANAGER_SUGGESTED_AUDIENCE_MAX_AGES);
}

export function parseAdsManagerSuggestedAudienceGender(
  value: string | undefined | null
): AdsManagerSuggestedAudienceGender | undefined {
  return parseAudienceValue(value, ADS_MANAGER_SUGGESTED_AUDIENCE_GENDERS);
}

export function isValidCreateAdSuggestedAudience(
  audience: CreateAdSuggestedAudience
): boolean {
  return readAgeValue(audience.minAge) <= readAgeValue(audience.maxAge);
}

export function normalizeCreateAdSuggestedAudienceDetailedTargeting(
  values: AdsManagerDetailedTargetingTarget[]
): AdsManagerDetailedTargetingTarget[] {
  const normalized = values
    .map((value) => normalizeDetailedTargetingTarget(value))
    .filter((value): value is AdsManagerDetailedTargetingTarget => Boolean(value));
  const unique = new Map<string, AdsManagerDetailedTargetingTarget>();
  for (const value of normalized) {
    const key = value.uniqueId || `${value.category}:${normalizeAdsManagerDetailedTargetingName(value.name)}`;
    if (!unique.has(key)) {
      unique.set(key, value);
    }
  }
  return Array.from(unique.values());
}

export function parseCreateAdSuggestedAudienceDetailedTargetingText(
  value: string,
  recognized: AdsManagerDetailedTargetingTarget[] = []
): AdsManagerDetailedTargetingTarget[] {
  let category: AdsManagerDetailedTargetingCategory = 'interest';
  const targets = value
    .split(/[;；\r\n]+/)
    .flatMap((segment) => {
      const trimmed = segment.trim();
      if (!trimmed) {
        return [];
      }
      const match = trimmed.match(
        /^(兴趣|interests?|行为|behaviors?|人口统计数据|demographics?)\s*[:：]\s*(.*)$/i
      );
      if (match) {
        category = readDetailedTargetingCategory(match[1] ?? '');
      }
      const names = splitDetailedTargetingNames(match?.[2] ?? trimmed);
      return names.map((name) => createDetailedTargetingTarget(name, category));
    });

  const known = normalizeCreateAdSuggestedAudienceDetailedTargeting(recognized);
  return normalizeCreateAdSuggestedAudienceDetailedTargeting(targets).map((target) => {
    const matches = known.filter((item) => item.category === target.category &&
      normalizeAdsManagerDetailedTargetingName(item.name) === normalizeAdsManagerDetailedTargetingName(target.name));
    return matches.length === 1 ? { ...matches[0]!, name: target.name } : target;
  });
}

export function formatCreateAdSuggestedAudienceDetailedTargeting(
  values: AdsManagerDetailedTargetingTarget[]
): string {
  const grouped = new Map<AdsManagerDetailedTargetingCategory, string[]>();
  for (const value of normalizeCreateAdSuggestedAudienceDetailedTargeting(values)) {
    const names = grouped.get(value.category) ?? [];
    names.push(value.name);
    grouped.set(value.category, names);
  }
  return Array.from(grouped, ([category, names]) => (
    `${formatDetailedTargetingCategory(category)}：${names.join('；')}`
  )).join('；');
}

export function normalizeAdsManagerDetailedTargetingName(value: string): string {
  return value
    .replace(/[\u200b\u200c\u200d\ufeff]/g, '')
    .replace(/[（(][^（）()]*[）)]/g, '')
    .trim()
    .toLocaleLowerCase();
}

export function readAdsManagerDetailedTargetingCategory(
  type: string
): AdsManagerDetailedTargetingCategory {
  if (type === 'interests') {
    return 'interest';
  }
  if (type === 'behaviors') {
    return 'behavior';
  }
  return 'demographic';
}

function parseAudienceValue<T extends string>(value: string | undefined | null, values: readonly T[]): T | undefined {
  const candidate = value?.trim();
  return candidate ? values.find((item) => item === candidate) : undefined;
}

function normalizeDetailedTargetingTarget(
  value: AdsManagerDetailedTargetingTarget
): AdsManagerDetailedTargetingTarget | undefined {
  const name = value.name
    .replace(/[\u200b\u200c\u200d\ufeff]/g, '')
    .replace(/^(?:兴趣|interests?|行为|behaviors?|人口统计数据|demographics?)\s*[:：]\s*/i, '')
    .replace(/[（(][^（）()]*[）)]/g, '')
    .trim();
  if (!name) {
    return undefined;
  }

  let type = value.type.trim();
  let id = value.id.trim();
  let uniqueId = value.uniqueId.trim();
  if (uniqueId) {
    const separator = uniqueId.indexOf('.');
    if (separator > 0) {
      type ||= uniqueId.slice(0, separator);
      id ||= uniqueId.slice(separator + 1);
    }
  }
  if (!type) {
    type = value.category === 'interest' ? 'interests' : value.category === 'behavior' ? 'behaviors' : '';
  }
  if (!uniqueId && type && id) {
    uniqueId = `${type}.${id}`;
  }

  return {
    name,
    category: type ? readAdsManagerDetailedTargetingCategory(type) : value.category,
    type,
    id,
    uniqueId
  };
}

function splitDetailedTargetingNames(value: string): string[] {
  return value
    .split(/[,，、|]|\b(?:or)\b|或/i)
    .map((name) => name.trim())
    .filter(Boolean);
}

function createDetailedTargetingTarget(
  name: string,
  category: AdsManagerDetailedTargetingCategory
): AdsManagerDetailedTargetingTarget {
  return {
    name,
    category,
    type: category === 'interest' ? 'interests' : category === 'behavior' ? 'behaviors' : '',
    id: '',
    uniqueId: ''
  };
}

function readDetailedTargetingCategory(value: string): AdsManagerDetailedTargetingCategory {
  if (/^(?:行为|behaviors?)$/i.test(value)) {
    return 'behavior';
  }
  if (/^(?:人口统计数据|demographics?)$/i.test(value)) {
    return 'demographic';
  }
  return 'interest';
}

function formatDetailedTargetingCategory(category: AdsManagerDetailedTargetingCategory): string {
  if (category === 'behavior') {
    return '行为';
  }
  if (category === 'demographic') {
    return '人口统计数据';
  }
  return '兴趣';
}

function readAgeValue(value: AdsManagerSuggestedAudienceMinAge | AdsManagerSuggestedAudienceMaxAge): number {
  return Number.parseInt(value, 10);
}
