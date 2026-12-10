export interface AdsManagerRegionDefinition {
  countryCode: string;
  chineseName: string;
  searchQuery: string;
}

const ADS_MANAGER_REGION_DEFINITIONS: AdsManagerRegionDefinition[] = ([
  ['US', '美国'],
  ['UM', '美国本土外小岛屿'],
  ['HK', '香港'],
  ['FR', '法国'],
  ['GB', '英国'],
  ['DE', '德国'],
  ['ES', '西班牙'],
  ['IT', '意大利'],
  ['NL', '荷兰'],
  ['PL', '波兰'],
  ['PT', '葡萄牙'],
  ['IE', '爱尔兰'],
  ['CH', '瑞士'],
  ['SE', '瑞典'],
  ['NO', '挪威'],
  ['DK', '丹麦'],
  ['FI', '芬兰'],
  ['BE', '比利时'],
  ['AT', '奥地利'],
  ['GR', '希腊'],
  ['CZ', '捷克'],
  ['HU', '匈牙利'],
  ['RO', '罗马尼亚'],
  ['CA', '加拿大'],
  ['AU', '澳大利亚'],
  ['NZ', '新西兰'],
  ['JP', '日本'],
  ['KR', '韩国'],
  ['TW', '台湾'],
  ['SG', '新加坡'],
  ['MY', '马来西亚'],
  ['TH', '泰国'],
  ['PH', '菲律宾'],
  ['ID', '印度尼西亚'],
  ['VN', '越南'],
  ['IN', '印度'],
  ['AE', '阿联酋'],
  ['SA', '沙特阿拉伯'],
  ['CN', '中国'],
  ['MX', '墨西哥'],
  ['BR', '巴西'],
  ['AR', '阿根廷'],
  ['CL', '智利'],
  ['CO', '哥伦比亚'],
  ['PE', '秘鲁'],
  ['ZA', '南非']
] as const).map(([countryCode, chineseName]) => ({
  countryCode,
  chineseName,
  searchQuery: chineseName
}));

const REGION_BY_CODE = new Map(
  ADS_MANAGER_REGION_DEFINITIONS.map((definition) => [definition.countryCode, definition])
);
const REGION_BY_CHINESE_NAME = new Map(
  ADS_MANAGER_REGION_DEFINITIONS.map((definition) => [definition.chineseName, definition])
);

export function resolveAdsManagerRegionByCode(
  value: string
): AdsManagerRegionDefinition | undefined {
  return REGION_BY_CODE.get(value.trim().toUpperCase());
}

export function resolveAdsManagerRegionByChineseName(
  value: string
): AdsManagerRegionDefinition | undefined {
  return REGION_BY_CHINESE_NAME.get(value.trim());
}

export function mapAdsManagerRegionCodesToChineseNames(values: string[]): string[] {
  const unknownCodes: string[] = [];
  const namesByCode = new Map<string, string>();
  const seenCodes = new Set<string>();

  for (const value of values) {
    const countryCode = value.trim().toUpperCase();
    if (!countryCode || seenCodes.has(countryCode)) {
      continue;
    }
    seenCodes.add(countryCode);
    const definition = resolveAdsManagerRegionByCode(countryCode);
    if (!definition) {
      unknownCodes.push(countryCode);
      continue;
    }
    namesByCode.set(countryCode, definition.chineseName);
  }

  if (unknownCodes.length > 0) {
    throw new Error(`未收录地区代码：${unknownCodes.join('、')}，请补充 Ads Manager 地区映射`);
  }

  return Array.from(namesByCode.values());
}
