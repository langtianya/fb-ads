import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  resolveSourceIdForAccount,
  resolveSourceNameForAccount,
  resolveTargetAccountIds
} from '../../shared/sourceMapping.js';
import type { AdAccountAssetSummaryProgress, AdAccountOption, AutomationConfig, ExecutionLogEntry } from '../../shared/types.js';

interface ResetExecutionStateOptions {
  preserveLogs?: boolean;
}

interface PatchTargetAccountsOptions extends ResetExecutionStateOptions {
  removeAccountIds?: string[];
}

interface UseAdAccountsOptions {
  config: AutomationConfig;
  selectedAccountIds: string[];
  setConfig: Dispatch<SetStateAction<AutomationConfig>>;
  setBusy(value: boolean): void;
  setStatus(message: string): void;
  appendExecutionLog(level: ExecutionLogEntry['level'], message: string): void;
  resetExecutionState(options?: ResetExecutionStateOptions): void;
  isCockpitLocked(): boolean;
  recordUserAction(action: string, details?: Record<string, unknown>): void;
  isMetaApiExecutionActive(): boolean;
}

export interface ListAdAccountsOptions {
  selectAccountIds?: string[];
  queriedAccounts?: AdAccountOption[];
}

export interface AssetSummaryProgress {
  current: number;
  total: number;
  accountId: string;
}

export function useAdAccounts({
  config,
  selectedAccountIds,
  setConfig,
  setBusy,
  setStatus,
  appendExecutionLog,
  resetExecutionState,
  isCockpitLocked,
  recordUserAction,
  isMetaApiExecutionActive
}: UseAdAccountsOptions) {
  const [apiAdAccounts, setApiAdAccounts] = useState<AdAccountOption[]>([]);
  const [assetSummaryLoadingAccountId, setAssetSummaryLoadingAccountId] = useState('');
  const [assetSummaryProgress, setAssetSummaryProgress] = useState<AssetSummaryProgress | null>(null);
  const assetSummaryCache = useRef(new Map<string, AdAccountOption>());
  const assetSummaryBatchActive = useRef(false);
  const cacheGeneration = useRef(0);

  const activeAdAccounts = apiAdAccounts;
  const accountOptions = buildAccountOptions(activeAdAccounts, selectedAccountIds);

  async function listAdAccounts(
    configOverride: AutomationConfig = config,
    options: ListAdAccountsOptions = {}
  ): Promise<AdAccountOption[]> {
    if (isCockpitLocked()) {
      return [];
    }

    setBusy(true);
    setStatus('正在查询');
    appendExecutionLog('info', '开始查询 Meta API 广告账户');
    clearAssetSummaryCache();
    setApiAdAccounts((current) => current.map(clearAccountAssetSummary));
    try {
      const accounts = options.queriedAccounts ?? await window.fbAdsAutomation.listAdAccounts(configOverride);
      const activeAccounts = accounts.filter((account) => account.account_status === undefined || account.account_status === 1);
      const nextAccounts = activeAccounts.length > 0 ? activeAccounts : accounts;
      const requestedIds = new Set((options.selectAccountIds ?? []).map(normalizeAccountId));
      const nextSelection = options.selectAccountIds !== undefined
        ? nextAccounts.filter(account => requestedIds.has(normalizeAccountId(account.id))).map(account => account.id)
        : resolveNextAccountSelection(nextAccounts, selectedAccountIds);

      setApiAdAccounts(nextAccounts);
      if (configOverride.operationMode === 'create-ad') setConfig(current => ({
        ...current,
        createAdAccounts: {
          ...current.createAdAccounts,
          ...Object.fromEntries(nextAccounts.map(account => [account.id, {
            targetPixelId: '', materials: [],
            ...current.createAdAccounts[account.id],
            targetPageId: current.excelImportId ? current.createAdAccounts[account.id]?.targetPageId ?? '' : current.createAdApi.targetPageId,
            accountName: account.name,
            currency: account.currency ?? '', timezone: account.timezone_name ?? ''
          }]))
        }
      }));
      patchTargetAccounts(nextSelection, { preserveLogs: true });
      appendExecutionLog(nextAccounts.length > 0 ? 'success' : 'warning', formatAdAccountQueryLogMessage(accounts));
      setStatus(nextAccounts.length > 0 ? `已查询到 ${nextAccounts.length} 个广告账户` : '未查询到广告账户');
      return nextAccounts;
    } catch (error) {
      const message = readErrorMessage(error);
      appendExecutionLog('error', `Meta API 广告账户查询失败：${message}`);
      setStatus(`广告账户查询失败：${message}`);
      return [];
    } finally {
      setBusy(false);
    }
  }

  function toggleTargetAccount(accountId: string, checked: boolean) {

    const nextIds = checked
      ? [...selectedAccountIds, accountId]
      : selectedAccountIds.filter((id) => id !== accountId);
    const uniqueIds = Array.from(new Set(nextIds));
    patchTargetAccounts(uniqueIds);
  }

  function selectAllAdAccounts() {

    const ids = accountOptions.map((account) => account.id);
    patchTargetAccounts(ids);
  }

  function invertAdAccountSelection() {

    const selectedSet = new Set(selectedAccountIds);
    patchTargetAccounts(accountOptions.filter((account) => !selectedSet.has(account.id)).map((account) => account.id));
  }

  function patchTargetAccounts(accountIds: string[], options: PatchTargetAccountsOptions = {}) {
    if (isCockpitLocked()) {
      return;
    }

    const uniqueIds = Array.from(new Set(accountIds.map((id) => id.trim()).filter(Boolean)));
    setConfig((current) => {
      const sourceIdsByAccount = { ...(current.sourceIdsByAccount ?? {}) };
      const sourceNamesByAccount = { ...(current.sourceNamesByAccount ?? {}) };
      for (const accountId of options.removeAccountIds ?? []) {
        delete sourceIdsByAccount[accountId];
        delete sourceNamesByAccount[accountId];
      }
      const previousPrimaryId = resolveTargetAccountIds(current)[0] ?? '';

      if (uniqueIds.length > 1 && previousPrimaryId && uniqueIds.includes(previousPrimaryId)) {
        if (!sourceIdsByAccount[previousPrimaryId] && current.sourceId.trim()) {
          sourceIdsByAccount[previousPrimaryId] = current.sourceId;
        }
        if (!sourceNamesByAccount[previousPrimaryId] && current.sourceName.trim()) {
          sourceNamesByAccount[previousPrimaryId] = current.sourceName;
        }
      }

      const primaryId = uniqueIds[0] ?? '';
      return {
        ...current,
        accountId: primaryId,
        targetAccountIds: uniqueIds,
        sourceId: primaryId
          ? resolveSourceIdForAccount({ ...current, sourceIdsByAccount }, primaryId, uniqueIds)
          : options.removeAccountIds?.length ? '' : current.sourceId,
        sourceName: primaryId
          ? resolveSourceNameForAccount({ ...current, sourceNamesByAccount }, primaryId, uniqueIds)
          : options.removeAccountIds?.length ? '' : current.sourceName,
        sourceIdsByAccount,
        sourceNamesByAccount
      };
    });
    if (options.preserveLogs) {
      resetExecutionState({ preserveLogs: true });
    } else {
      resetExecutionState();
    }
  }

  function clearAdAccounts() {
    clearAssetSummaryCache();
    setAssetSummaryLoadingAccountId('');
    setAssetSummaryProgress(null);
    setApiAdAccounts([]);
  }

  function clearAssetSummaryCache() {
    cacheGeneration.current += 1;
    assetSummaryCache.current.clear();
  }

  async function loadSelectedAssetSummaries() {

    if (assetSummaryBatchActive.current) {
      setStatus('另一个广告账户的资产概览正在加载，请等待完成');
      return;
    }
    if (isMetaApiExecutionActive()) {
      setStatus('Meta API 任务正在执行，请等待完成后再加载账户资产概览');
      return;
    }
    const accountIds = selectedAccountIds.filter((accountId) => apiAdAccounts.some((account) => account.id === accountId));
    if (accountIds.length === 0) {
      setStatus('请先选择要加载资产概览的广告账户');
      return;
    }

    const generation = cacheGeneration.current;
    let completed = 0;
    assetSummaryBatchActive.current = true;
    const requestId = `asset-summary-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const firstAccountId = accountIds[0]!;
    setAssetSummaryProgress({ current: 1, total: accountIds.length, accountId: firstAccountId });
    setAssetSummaryLoadingAccountId(firstAccountId);
    appendExecutionLog('info', `开始批量查询广告账户资产概览：共 ${accountIds.length} 个账户`);
    const removeProgressListener = window.fbAdsAutomation.onAdAccountAssetSummaryProgress((progress: AdAccountAssetSummaryProgress) => {
      if (progress.requestId !== requestId || cacheGeneration.current !== generation) return;
      setAssetSummaryProgress({ current: progress.current, total: progress.total, accountId: progress.accountId });
      setAssetSummaryLoadingAccountId(progress.accountId);
      if (progress.phase === 'started') {
        setStatus(`正在加载账户 ${progress.accountId} 的资产概览（${progress.current}/${progress.total}）`);
        appendExecutionLog('info', `开始查询广告账户资产概览：${progress.accountId}（${progress.current}/${progress.total}）`);
        return;
      }
      if (!progress.summary) return;
      const summary = progress.summary;
      assetSummaryCache.current.set(progress.accountId, summary);
      setApiAdAccounts((current) => current.map((account) => account.id === progress.accountId ? { ...account, ...summary, name: account.name } : account));
      completed = progress.current;
      appendExecutionLog('success', `广告账户资产概览查询完成：${progress.accountId} / 广告系列 ${summary.campaignCount ?? 0} / 广告组 ${summary.adsetCount ?? 0} / 广告 ${summary.adCount ?? 0}`);
    });
    try {
      await window.fbAdsAutomation.getAdAccountAssetSummaries(config, accountIds, requestId);
      if (cacheGeneration.current !== generation) return;
      appendExecutionLog('success', `广告账户资产概览批量查询完成：成功 ${completed}，失败 0`);
      setStatus(`已加载 ${completed} 个广告账户的资产概览`);
    } catch (error) {
      if (cacheGeneration.current !== generation) return;
      const message = readErrorMessage(error);
      const failedAccountId = accountIds[completed] ?? assetSummaryLoadingAccountId;
      const remaining = Math.max(0, accountIds.length - completed - 1);
      appendExecutionLog('warning', `广告账户资产概览批量查询已停止：成功 ${completed}，失败账户 ${failedAccountId}，剩余 ${remaining} 个未执行；${message}`);
      setStatus(`账户 ${failedAccountId} 的资产概览加载失败，已停止后续查询：${message}`);
    } finally {
      removeProgressListener();
      setAssetSummaryLoadingAccountId('');
      setAssetSummaryProgress(null);
      assetSummaryBatchActive.current = false;
    }
  }

  return {
    accountOptions,
    assetSummaryLoadingAccountId,
    assetSummaryProgress,
    clearAdAccounts,
    listAdAccounts,
    invertAdAccountSelection,
    loadSelectedAssetSummaries,
    patchTargetAccounts,
    selectAllAdAccounts,
    toggleTargetAccount
  };
}

function normalizeAccountId(value: string): string {
  return value.trim().replace(/^act_/, '');
}

function buildAccountOptions(accounts: AdAccountOption[], selectedIds: string[]): AdAccountOption[] {
  const accountMap = new Map(accounts.map((account) => [account.id, account]));
  for (const selectedId of selectedIds) {
    if (!accountMap.has(selectedId)) {
      accountMap.set(selectedId, { id: selectedId, name: '手动输入账户' });
    }
  }
  return Array.from(accountMap.values());
}

function clearAccountAssetSummary(account: AdAccountOption): AdAccountOption {
  const {
    campaignCount: _campaignCount,
    campaignNames: _campaignNames,
    adsetCount: _adsetCount,
    adsetNames: _adsetNames,
    adCount: _adCount,
    adNames: _adNames,
    ...accountBasics
  } = account;
  return accountBasics;
}

export function resolveNextAccountSelection(accounts: AdAccountOption[], selectedIds: string[]): string[] {
  const existingSelection = selectedIds.filter((id) => accounts.some((account) => account.id === id));
  if (existingSelection.length > 0) {
    return existingSelection;
  }

  return accounts[0] ? [accounts[0].id] : [];
}

export function formatAdAccountQueryLogMessage(accounts: AdAccountOption[]): string {
  if (accounts.length === 0) {
    return 'Meta API 广告账户查询完成：返回 0 个；未查询到广告账户';
  }

  return `Meta API 广告账户查询完成：返回 ${accounts.length} 个；${accounts.map((account) => formatNameAndId(account.name, account.id, '未命名账户')).join('；')}`;
}

function formatNameAndId(name: string | undefined, id: string | undefined, fallback: string): string {
  const displayName = name?.trim() || fallback;
  const displayId = id?.trim() || '无 ID';
  return `${displayName} / ${displayId}`;
}

function readErrorMessage(error: unknown): string {
  const message = error instanceof Error && error.message ? error.message : '未知错误';
  const detail = message.replace(
    /^Error invoking remote method '[^']+':\s*(?:(?:TypeError|Error):\s*)?/,
    ''
  );
  return detail === 'fetch failed'
    ? '无法连接 Meta API，请检查网络或代理设置后重试'
    : detail;
}
