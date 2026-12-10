import { useState } from 'react';
import type { AutomationConfig, BusinessPortfolio, ExecutionLogEntry } from '../../shared/types.js';
import type { WorkspaceTab } from '../workspaceToolbarUi.js';

export type BusinessQueryErrorKind = 'permission' | 'token' | 'pagination' | 'other';

export interface BusinessQueryError {
  kind: BusinessQueryErrorKind;
  detail: string;
}

interface UseBusinessesOptions {
  config: AutomationConfig;
  setBusy(value: boolean): void;
  setStatus(message: string): void;
  appendExecutionLog(level: ExecutionLogEntry['level'], message: string): void;
  setActiveTab(tab: WorkspaceTab): void;
  isCockpitLocked(): boolean;
}

export function useBusinesses({
  config,
  setBusy,
  setStatus,
  appendExecutionLog,
  setActiveTab,
  isCockpitLocked
}: UseBusinessesOptions) {
  const [businesses, setBusinesses] = useState<BusinessPortfolio[]>([]);
  const [businessesLoaded, setBusinessesLoaded] = useState(false);
  const [businessesError, setBusinessesError] = useState<BusinessQueryError | null>(null);

  async function listBusinesses(configOverride: AutomationConfig = config) {
    if (isCockpitLocked()) {
      return;
    }

    setActiveTab('businesses');
    setBusinessesError(null);
    if (!configOverride.accessToken.trim()) {
      const error = { kind: 'token', detail: '' } satisfies BusinessQueryError;
      setBusinesses([]);
      setBusinessesLoaded(true);
      setBusinessesError(error);
      setStatus('商务资产查询失败：请先完成 Facebook 授权');
      appendExecutionLog('error', '商务资产查询失败：缺少 Facebook Access Token');
      return;
    }

    setBusy(true);
    setStatus('正在查询 Business 商务资产');
    appendExecutionLog('info', '开始查询 Business、Owned 和 Client 广告账户');
    try {
      const result = await window.fbAdsAutomation.listBusinesses(configOverride);
      setBusinesses(result);
      setBusinessesLoaded(true);
      setBusinessesError(null);
      const accountCount = result.reduce((total, business) => total + business.adAccounts.length, 0);
      if (result.length === 0) {
        setStatus('未查询到可访问的 Business 商务资产');
        appendExecutionLog('warning', 'Business 查询完成：当前授权用户没有可访问的 Business');
      } else {
        setStatus(`已查询到 ${result.length} 个 Business、${accountCount} 个广告账户`);
        appendExecutionLog('success', `Business 查询完成：${result.length} 个 Business、${accountCount} 个广告账户`);
      }
    } catch (error) {
      const detail = sanitizeBusinessErrorDetail(readErrorMessage(error));
      setBusinesses([]);
      setBusinessesLoaded(true);
      setBusinessesError(classifyBusinessQueryError(detail));
      setStatus(`商务资产查询失败：${detail}`);
      appendExecutionLog('error', `Business 商务资产查询失败：${detail}`);
    } finally {
      setBusy(false);
    }
  }

  function clearBusinesses() {
    setBusinesses([]);
    setBusinessesLoaded(false);
    setBusinessesError(null);
  }

  return {
    businesses,
    businessesError,
    businessesLoaded,
    clearBusinesses,
    listBusinesses
  };
}

export function classifyBusinessQueryError(detail: string): BusinessQueryError {
  const normalized = detail.toLowerCase();
  if (normalized.includes('分页查询失败') || normalized.includes('paging')) {
    return { kind: 'pagination', detail };
  }
  if (
    normalized.includes('access token') ||
    normalized.includes('token') ||
    normalized.includes('code=190') ||
    normalized.includes('过期')
  ) {
    return { kind: 'token', detail };
  }
  if (
    normalized.includes('business_management') ||
    normalized.includes('权限不足') ||
    normalized.includes('permission') ||
    normalized.includes('code=200')
  ) {
    return { kind: 'permission', detail };
  }
  return { kind: 'other', detail };
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : String(error || '未知错误');
}

function sanitizeBusinessErrorDetail(detail: string): string {
  return detail
    .replace(/([?&]access_token=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/([?&]appsecret_proof=)[^&\s]+/gi, '$1[REDACTED]');
}
