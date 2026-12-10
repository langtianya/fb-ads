const COUNTRY_LABELS = {
  US: ['US', 'U.S.', 'USA', 'United States', 'United States of America', '美国', '美國'],
  CN: ['CN', 'China', 'Mainland China', '中国', '中國']
};

const REGION_FIELD = /(地区|国家|Locations?|Countries?|Country|Lokalizacje|Kraje)/i;
const INCLUDE_WORD = /(包含|包括|已包含|Included?|Includes?|Include)/i;
const EXCLUDE_WORD = /(排除|不包括|Excluded?|Excludes?|Exclude)/i;
const NON_TARGETING_REGION_FIELD = /(转化发生位置|Conversion event location|Conversion location)/i;
const CJK = /[\u3400-\u9fff]/;
const KNOWN_COUNTRY_PATTERN = '(?:United States(?: of America)?|U\\.S\\.|USA|US|Mainland China|China|CN|美国|美國|中国|中國)';

function expectedCountryLabels(country) {
  const rawCountry = String(country || '').trim();
  const code = rawCountry.toUpperCase();
  const labels = COUNTRY_LABELS[code] || [rawCountry, code];
  return Array.from(new Set([rawCountry, code, ...labels].filter(Boolean)));
}

function compareRegionToCountry(regionText, desiredCountry) {
  const detectedRegionText = sanitizeText(regionText);
  const expectedLabels = expectedCountryLabels(desiredCountry);
  const matchedLabels = expectedLabels.filter((label) => containsCountryLabel(detectedRegionText, label));

  if (!detectedRegionText) {
    return buildComparison(false, 'empty-region-text', detectedRegionText, desiredCountry, expectedLabels, matchedLabels);
  }
  if (EXCLUDE_WORD.test(detectedRegionText)) {
    return buildComparison(false, 'contains-excluded-region', detectedRegionText, desiredCountry, expectedLabels, matchedLabels);
  }
  if (matchedLabels.length === 0) {
    return buildComparison(false, 'missing-expected-country', detectedRegionText, desiredCountry, expectedLabels, matchedLabels);
  }

  const remainder = stripCountryOnlyBoilerplate(detectedRegionText, expectedLabels);
  if (remainder) {
    return {
      ...buildComparison(false, 'contains-extra-region-detail', detectedRegionText, desiredCountry, expectedLabels, matchedLabels),
      extraRegionDetail: remainder
    };
  }

  return buildComparison(true, 'matched-country-only', detectedRegionText, desiredCountry, expectedLabels, matchedLabels);
}

function pickRegionTextCandidate(texts) {
  const candidates = Array.from(new Set((texts || [])
    .map(sanitizeText)
    .map(extractRegionSnippet)
    .filter((text) =>
      text &&
      text.length <= 240 &&
      REGION_FIELD.test(text) &&
      !NON_TARGETING_REGION_FIELD.test(text)
    )));

  if (candidates.length === 0) {
    return '';
  }

  const includeCandidates = candidates.filter((text) => INCLUDE_WORD.test(text));
  const sortable = includeCandidates.length > 0 ? includeCandidates : candidates;

  sortable.sort((left, right) => {
    const leftHasInclude = INCLUDE_WORD.test(left) ? 0 : 1;
    const rightHasInclude = INCLUDE_WORD.test(right) ? 0 : 1;
    return leftHasInclude - rightHasInclude || left.length - right.length;
  });

  return sortable[0];
}

function extractRegionSnippet(text) {
  const cleanText = sanitizeText(text);
  const patterns = [
    new RegExp(`(?:地区|国家)\\s*(?:包含|包括|已包含)\\s*[:：]?\\s*${KNOWN_COUNTRY_PATTERN}`, 'i'),
    new RegExp(`(?:Locations?|Countries?|Country)\\s*(?:Included?|Includes?|Include)?\\s*:?\\s*${KNOWN_COUNTRY_PATTERN}`, 'i')
  ];

  for (const pattern of patterns) {
    const match = cleanText.match(pattern);
    if (match) {
      return sanitizeText(match[0]);
    }
  }

  return cleanText;
}

function buildComparison(matches, reason, detectedRegionText, desiredCountry, expectedLabels, matchedLabels) {
  return {
    matches,
    reason,
    desiredCountry,
    expectedLabels,
    matchedLabels,
    detectedRegionText
  };
}

function stripCountryOnlyBoilerplate(text, expectedLabels) {
  let result = ` ${String(text).toLowerCase()} `;
  for (const label of expectedLabels) {
    result = replaceCountryLabel(result, label, ' ');
  }
  result = result
    .replace(/地区|国家|区域|位置|地点|受众|包含|包括|已包含|已选择/g, ' ')
    .replace(/\b(locations?|countries?|country|included?|includes?|include|selected|people|living|recently|in|or|this|area)\b/gi, ' ')
    .replace(/[\s:：,，;；|/\\()[\]{}<>"'._-]+/g, '');
  return result;
}

function containsCountryLabel(text, label) {
  if (!label) {
    return false;
  }
  const source = String(text || '');
  const target = String(label);
  if (CJK.test(target)) {
    return source.includes(target);
  }
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(target)}(?=$|[^a-z0-9])`, 'i').test(source);
}

function replaceCountryLabel(text, label, replacement) {
  if (!label) {
    return text;
  }
  if (CJK.test(label)) {
    return text.split(label.toLowerCase()).join(replacement);
  }
  return text.replace(new RegExp(`(^|[^a-z0-9])${escapeRegExp(label)}(?=$|[^a-z0-9])`, 'gi'), replacement);
}

function sanitizeText(value) {
  return String(value || '')
    .replace(/[\u200b\u200c\u200d\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  compareRegionToCountry,
  expectedCountryLabels,
  pickRegionTextCandidate
};
