const REGION_PREFIX_PATTERN = /^(include|includes|included|contains|location|locations|region|country\/region|包含|地区|区域|位置|国家\/地区)\s*[:：]?\s*/i;

export function splitRegionTokens(value: string): string[] {
  const stripped = value.replace(REGION_PREFIX_PATTERN, '').trim();
  if (!stripped) {
    return [];
  }
  return Array.from(
    new Set(
      stripped
        .split(/[,\，、|]/)
        .map((token) => token.trim())
        .filter((token) => token.length > 0)
    )
  );
}
