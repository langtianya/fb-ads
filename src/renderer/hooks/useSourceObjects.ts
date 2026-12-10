import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { formatSourceTypeLabel } from '../../shared/displayLabels.js';
import { resolveSourceIdForAccount, resolveTargetAccountIds } from '../../shared/sourceMapping.js';
import type {
  AutomationConfig,
  ExecutionLogEntry,
  SourceObjectOption,
  SourceType
} from '../../shared/types.js';

interface ResetExecutionStateOptions {
  preserveLogs?: boolean;
}

interface UseSourceObjectsOptions {
  config: AutomationConfig;
  selectedAccountIds: string[];
  setConfig: Dispatch<SetStateAction<AutomationConfig>>;
  setBusy(value: boolean): void;
  setStatus(message: string): void;
  appendExecutionLog(level: ExecutionLogEntry['level'], message: string): void;
  resetExecutionState(options?: ResetExecutionStateOptions): void;
  isCockpitLocked(): boolean;
  recordUserAction(action: string, details?: Record<string, unknown>): void;
}

interface SourceSelectionCache {
  sourceName: string;
  sourceId: string;
  sourceNamesByAccount: Record<string, string>;
  sourceIdsByAccount: Record<string, string>;
}

type SourceObjectsCache = Record<SourceType, Record<string, SourceObjectOption[]>>;
type SourceSelectionsCache = Partial<Record<SourceType, SourceSelectionCache>>;

export function useSourceObjects({
  config,
  selectedAccountIds,
  setConfig,
  setBusy,
  setStatus,
  appendExecutionLog,
  resetExecutionState,
  isCockpitLocked,
  recordUserAction
}: UseSourceObjectsOptions) {
  const [sourceObjectsByAccount, setSourceObjectsByAccount] = useState<Record<string, SourceObjectOption[]>>({});
  const sourceObjectsCache = useRef<SourceObjectsCache>({ campaign: {}, adset: {} });
  const sourceSelectionsCache = useRef<SourceSelectionsCache>({});
  const activeSourceType = useRef(config.sourceType);
  activeSourceType.current = config.sourceType;

  async function listSourceObjects() {
    if (isCockpitLocked()) {
      return;
    }

    if (selectedAccountIds.length === 0) {
      recordUserAction('源对象查询未开始', {
        reason: 'no-selected-ad-accounts',
        sourceType: config.sourceType
      });
      appendExecutionLog('warning', '源对象查询未开始：请先查询并选择广告账户');
      setStatus('请先查询并选择广告账户');
      return;
    }

    const queriedSourceType = config.sourceType;
    setBusy(true);
    setStatus('正在查询源对象');
    appendExecutionLog(
      'info',
      `开始查询 Meta API 源对象：${formatSourceTypeLabel(config.sourceType)} / ${selectedAccountIds.join('、')}`
    );
    try {
      const nextObjectsByAccount: Record<string, SourceObjectOption[]> = {};
      for (const accountId of selectedAccountIds) {
        nextObjectsByAccount[accountId] = await window.fbAdsAutomation.listSourceObjects(
          config,
          accountId,
          queriedSourceType
        );
      }

      const total = Object.values(nextObjectsByAccount).reduce((sum, objects) => sum + objects.length, 0);
      {
        const nextCachedObjects = {
          ...sourceObjectsCache.current[queriedSourceType],
          ...nextObjectsByAccount
        };
        sourceObjectsCache.current[queriedSourceType] = nextCachedObjects;
        if (activeSourceType.current === queriedSourceType) {
          setSourceObjectsByAccount(nextCachedObjects);
        }
      }
      appendExecutionLog(total > 0 ? 'success' : 'warning', formatSourceObjectQueryLogMessage(queriedSourceType, nextObjectsByAccount));
      setStatus(`已查询到 ${total} 个${formatSourceTypeLabel(queriedSourceType)}源对象`);
    } catch (error) {
      const message = readErrorMessage(error);
      appendExecutionLog('error', `Meta API 源对象查询失败：${message}`);
      setStatus(`源对象查询失败：${message}`);
    } finally {
      setBusy(false);
    }
  }

  function patchAccountSource(accountId: string, patch: { sourceName?: string; sourceId?: string }) {
    if (isCockpitLocked()) {
      return;
    }

    setConfig((current) => {
      const selectedIds = resolveTargetAccountIds(current);
      const sourceIdsByAccount = { ...(current.sourceIdsByAccount ?? {}) };
      const sourceNamesByAccount = { ...(current.sourceNamesByAccount ?? {}) };

      if (patch.sourceName !== undefined) {
        sourceNamesByAccount[accountId] = patch.sourceName;
      }
      if (patch.sourceId !== undefined) {
        sourceIdsByAccount[accountId] = patch.sourceId;
      }

      const isPrimary = selectedIds[0] === accountId || selectedIds.length <= 1;
      const nextConfig = {
        ...current,
        sourceName: isPrimary && patch.sourceName !== undefined ? patch.sourceName : current.sourceName,
        sourceId: isPrimary && patch.sourceId !== undefined ? patch.sourceId : current.sourceId,
        sourceNamesByAccount,
        sourceIdsByAccount
      };
      {
        sourceSelectionsCache.current[current.sourceType] = readSourceSelection(nextConfig);
      }
      return nextConfig;
    });
    resetExecutionState();
  }

  function selectSourceType(sourceType: string) {
    if (isCockpitLocked()) {
      return;
    }

    const nextSourceType = sourceType as SourceType;
    activeSourceType.current = nextSourceType;
    {
      sourceSelectionsCache.current[config.sourceType] = readSourceSelection(config);
      setSourceObjectsByAccount(sourceObjectsCache.current[nextSourceType]);
      setConfig((current) => {
        const cachedSelection = sourceSelectionsCache.current[nextSourceType];
        return cachedSelection
          ? { ...current, ...cachedSelection, sourceType: nextSourceType, budgetLevel: nextSourceType === 'adset' ? 'adset' : current.budgetLevel }
          : clearSourceSelection(current, nextSourceType);
      });
    }
    resetExecutionState();
  }

  function clearSourceObjects() {
    sourceObjectsCache.current = { campaign: {}, adset: {} };
    sourceSelectionsCache.current = {};
    setSourceObjectsByAccount({});
  }

  return {
    clearSourceObjects,
    listSourceObjects,
    patchAccountSource,
    selectSourceType,
    sourceObjectsByAccount
  };
}

function readSourceSelection(config: AutomationConfig): SourceSelectionCache {
  return {
    sourceName: config.sourceName,
    sourceId: config.sourceId,
    sourceNamesByAccount: { ...(config.sourceNamesByAccount ?? {}) },
    sourceIdsByAccount: { ...(config.sourceIdsByAccount ?? {}) }
  };
}

function clearSourceSelection(config: AutomationConfig, sourceType: SourceType): AutomationConfig {
  return {
    ...config,
    sourceType,
    sourceName: '',
    sourceId: '',
    budgetLevel: sourceType === 'adset' ? 'adset' : config.budgetLevel,
    sourceNamesByAccount: {},
    sourceIdsByAccount: {}
  };
}

export function hasRequiredSourceObjects(config: AutomationConfig, selectedIds: string[]): boolean {
  if (selectedIds.length === 0) {
    return false;
  }
  if (config.operationMode === 'create-ad') {
    return true;
  }

  return selectedIds.every((accountId) => resolveSourceIdForAccount(config, accountId, selectedIds));
}

export function formatSourceObjectQueryLogMessage(
  sourceType: SourceType,
  objectsByAccount: Record<string, SourceObjectOption[]>
): string {
  const objectLabel = formatSourceTypeLabel(sourceType);
  const entries = Object.entries(objectsByAccount);
  const total = entries.reduce((sum, [, objects]) => sum + objects.length, 0);
  if (entries.length === 0) {
    return `Meta API 源对象查询完成：${objectLabel} 0 个；未选择广告账户`;
  }

  const details = entries
    .map(([accountId, objects]) => `${accountId}：${formatSourceObjectQueryLogItems(objects)}`)
    .join('；');
  return `Meta API 源对象查询完成：${objectLabel} ${total} 个；${details}`;
}

function formatSourceObjectQueryLogItems(objects: SourceObjectOption[]): string {
  if (objects.length === 0) {
    return '未查询到源对象';
  }

  return objects.map((object) => formatNameAndId(object.name, object.id, '未命名源对象')).join('；');
}

function formatNameAndId(name: string | undefined, id: string | undefined, fallback: string): string {
  const displayName = name?.trim() || fallback;
  const displayId = id?.trim() || '无 ID';
  return `${displayName} / ${displayId}`;
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : '未知错误';
}
