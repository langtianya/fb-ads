import type { AutomationConfig } from './types.js';

export function resolveTargetAccountIds(config: AutomationConfig): string[] {
  const selectedIds = Array.isArray(config.targetAccountIds) ? config.targetAccountIds : [];
  const ids = selectedIds.length > 0 ? selectedIds : [config.accountId];
  return ids.map((id) => id.trim()).filter(Boolean);
}

export function resolveSourceIdForAccount(
  config: AutomationConfig,
  accountId: string,
  accountIds = resolveTargetAccountIds(config)
): string {
  const mapped = config.sourceIdsByAccount?.[accountId]?.trim() ?? '';
  if (mapped) {
    return mapped;
  }

  return accountIds.length <= 1 ? config.sourceId.trim() : '';
}

export function resolveSourceNameForAccount(
  config: AutomationConfig,
  accountId: string,
  accountIds = resolveTargetAccountIds(config)
): string {
  const mapped = config.sourceNamesByAccount?.[accountId]?.trim() ?? '';
  if (mapped) {
    return mapped;
  }

  return accountIds.length <= 1 ? config.sourceName.trim() : '';
}

export function resolveFirstSourceId(config: AutomationConfig): string {
  const accountIds = resolveTargetAccountIds(config);
  const firstAccountId = accountIds[0] ?? '';
  return firstAccountId ? resolveSourceIdForAccount(config, firstAccountId, accountIds) : config.sourceId.trim();
}

export function resolveFirstSourceName(config: AutomationConfig): string {
  const accountIds = resolveTargetAccountIds(config);
  const firstAccountId = accountIds[0] ?? '';
  return firstAccountId ? resolveSourceNameForAccount(config, firstAccountId, accountIds) : config.sourceName.trim();
}
