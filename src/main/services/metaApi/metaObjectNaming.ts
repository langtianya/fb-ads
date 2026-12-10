/** Returns a trimmed object name, or undefined when the value is empty. */
export function readOptionalMetaObjectName(value: string | undefined): string | undefined {
  const name = value?.trim() ?? '';
  return name || undefined;
}

/** Builds the fallback name used when Meta copy endpoints do not receive a name. */
export function buildAutomaticMetaCopyName(
  sourceName: string | undefined,
  fallback: string
): string {
  return `${readOptionalMetaObjectName(sourceName) ?? fallback} - copy`;
}
