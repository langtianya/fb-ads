import { useState } from 'react';
import type {
  AutomationConfig,
  ExecutionLogEntry,
  FacebookPageAsset,
  FacebookPageDetails
} from '../../shared/types.js';
import type { WorkspaceTab } from '../workspaceToolbarUi.js';

export type PageQueryErrorKind = 'network' | 'permission' | 'token' | 'pagination' | 'other';

export interface PageQueryError {
  kind: PageQueryErrorKind;
  detail: string;
}

export type PageDetailsQueryErrorKind = PageQueryErrorKind | 'unavailable';

export interface PageDetailsQueryError {
  kind: PageDetailsQueryErrorKind;
  detail: string;
}

interface UsePagesOptions {
  config: AutomationConfig;
  setBusy(value: boolean): void;
  setStatus(message: string): void;
  appendExecutionLog(level: ExecutionLogEntry['level'], message: string): void;
  setActiveTab(tab: WorkspaceTab): void;
  isCockpitLocked(): boolean;
}

export function usePages({
  config,
  setBusy,
  setStatus,
  appendExecutionLog,
  setActiveTab,
  isCockpitLocked
}: UsePagesOptions) {
  const [pages, setPages] = useState<FacebookPageAsset[]>([]);
  const [pagesLoaded, setPagesLoaded] = useState(false);
  const [pagesError, setPagesError] = useState<PageQueryError | null>(null);
  const [selectedPageId, setSelectedPageId] = useState('');
  const [pageDetails, setPageDetails] = useState<FacebookPageDetails | null>(null);
  const [pageDetailsError, setPageDetailsError] = useState<PageDetailsQueryError | null>(null);
  const [pageDetailsLoadingPageId, setPageDetailsLoadingPageId] = useState('');

  async function listPages(configOverride: AutomationConfig = config) {
    if (isCockpitLocked()) {
      return;
    }

    setActiveTab('pages');
    setPagesError(null);
    setSelectedPageId('');
    setPageDetails(null);
    setPageDetailsError(null);
    setPageDetailsLoadingPageId('');
    if (!configOverride.accessToken.trim()) {
      const error = { kind: 'token', detail: '' } satisfies PageQueryError;
      setPages([]);
      setPagesLoaded(true);
      setPagesError(error);
      setStatus('公共主页查询失败：请先完成 Facebook 授权');
      appendExecutionLog('error', '公共主页查询失败：缺少 Facebook Access Token');
      return;
    }

    setBusy(true);
    setStatus('正在查询当前用户管理的 Facebook Page');
    appendExecutionLog('info', '开始查询当前用户管理的 Facebook Page');
    try {
      const result = await window.fbAdsAutomation.listPages(configOverride);
      setPages(result);
      setPagesLoaded(true);
      setPagesError(null);
      if (result.length === 0) {
        setStatus('未查询到当前用户管理的 Facebook Page');
        appendExecutionLog('warning', 'Page 查询完成：当前授权用户没有可访问的 Page');
      } else {
        setStatus(`已查询到 ${result.length} 个 Facebook Page`);
        appendExecutionLog('success', `Page 查询完成：${result.length} 个 Page`);
      }
    } catch (error) {
      const detail = sanitizePageErrorDetail(readErrorMessage(error));
      setPages([]);
      setPagesLoaded(true);
      setPagesError(classifyPageQueryError(detail));
      setStatus(`公共主页查询失败：${detail}`);
      appendExecutionLog('error', `Facebook Page 查询失败：${detail}`);
    } finally {
      setBusy(false);
    }
  }

  async function getPageDetails(pageId: string, configOverride: AutomationConfig = config) {
    if (isCockpitLocked()) {
      return;
    }

    setActiveTab('pages');
    setPageDetails(null);
    setPageDetailsError(null);
    if (!configOverride.accessToken.trim()) {
      const error = { kind: 'token', detail: '' } satisfies PageDetailsQueryError;
      setPageDetailsError(error);
      setStatus('Page 资料查询失败：请先完成 Facebook 授权');
      appendExecutionLog('error', 'Page 资料查询失败：缺少 Facebook Access Token');
      return;
    }

    const page = pages.find((candidate) => candidate.id === pageId);
    if (!page) {
      const detail = `当前 Page ${pageId} 不在已加载的 Page 列表中`;
      setPageDetailsError({ kind: 'unavailable', detail });
      setStatus(`Page 资料查询失败：${detail}`);
      appendExecutionLog('error', `Page 资料查询失败：${detail}`);
      return;
    }

    setPageDetailsLoadingPageId(pageId);
    setBusy(true);
    setStatus(`正在查询 Page 资料：${page.name}`);
    appendExecutionLog('info', `开始查询 Facebook Page 资料：${page.name} (${page.id})`);
    try {
      const result = await window.fbAdsAutomation.getPageDetails(configOverride, pageId);
      setPageDetails(result);
      setPageDetailsError(null);
      setStatus(`Page 资料查询完成：${result.name} (${result.id})`);
      appendExecutionLog('success', `Facebook Page 资料查询完成：${result.name} (${result.id})`);
    } catch (error) {
      const detail = sanitizePageErrorDetail(readErrorMessage(error));
      setPageDetails(null);
      setPageDetailsError(classifyPageDetailsQueryError(detail));
      setStatus(`Page 资料查询失败：${detail}`);
      appendExecutionLog('error', `Facebook Page 资料查询失败：${detail}`);
    } finally {
      setPageDetailsLoadingPageId('');
      setBusy(false);
    }
  }

  function selectPage(pageId: string) {
    const selectedPage = pages.find((page) => page.id === pageId);
    if (!selectedPage) {
      return;
    }
    setSelectedPageId(pageId);
    setStatus(`已选择 Page：${selectedPage.name} (${selectedPage.id})`);
    appendExecutionLog('info', `已选择 Facebook Page：${selectedPage.name} (${selectedPage.id})`);
  }

  function clearPages() {
    setPages([]);
    setPagesLoaded(false);
    setPagesError(null);
    setSelectedPageId('');
    setPageDetails(null);
    setPageDetailsError(null);
    setPageDetailsLoadingPageId('');
  }

  return {
    pages,
    pagesError,
    pagesLoaded,
    selectedPageId,
    pageDetails,
    pageDetailsError,
    pageDetailsLoadingPageId,
    clearPages,
    getPageDetails,
    listPages,
    selectPage
  };
}

export function classifyPageDetailsQueryError(detail: string): PageDetailsQueryError {
  const normalized = detail.toLowerCase();
  if (isPageNetworkError(normalized)) {
    return { kind: 'network', detail };
  }
  if (normalized.includes('分页查询失败') || normalized.includes('paging')) {
    return { kind: 'pagination', detail };
  }
  if (
    normalized.includes('code=190') ||
    normalized.includes('expired') ||
    normalized.includes('过期')
  ) {
    return { kind: 'token', detail };
  }
  if (
    normalized.includes('无法访问 page') ||
    normalized.includes('不在已加载的 page 列表') ||
    normalized.includes('未返回 page access token')
  ) {
    return { kind: 'unavailable', detail };
  }
  if (
    normalized.includes('pages_read_engagement') ||
    normalized.includes('pages_show_list') ||
    normalized.includes('权限不足') ||
    normalized.includes('permission') ||
    normalized.includes('code=200')
  ) {
    return { kind: 'permission', detail };
  }
  if (isExplicitTokenError(normalized)) {
    return { kind: 'token', detail };
  }
  return { kind: 'other', detail };
}

export function classifyPageQueryError(detail: string): PageQueryError {
  const normalized = detail.toLowerCase();
  if (isPageNetworkError(normalized)) {
    return { kind: 'network', detail };
  }
  if (normalized.includes('分页查询失败') || normalized.includes('paging')) {
    return { kind: 'pagination', detail };
  }
  if (
    isExplicitTokenError(normalized)
  ) {
    return { kind: 'token', detail };
  }
  if (
    normalized.includes('pages_show_list') ||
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

function sanitizePageErrorDetail(detail: string): string {
  return detail
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^(?:(?:TypeError|Error):\s*)+/i, '')
    .replace(/([?&]access_token=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/([?&]appsecret_proof=)[^&\s]+/gi, '$1[REDACTED]');
}

function isPageNetworkError(normalized: string): boolean {
  return normalized.startsWith('无法连接 meta api') || normalized.startsWith('代理连接失败');
}

function isExplicitTokenError(normalized: string): boolean {
  return normalized.includes('code=190')
    || normalized.includes('oauth access token')
    || normalized.includes('access token has expired')
    || normalized.includes('access token is invalid')
    || normalized.includes('invalid oauth')
    || normalized.includes('token 已过期')
    || normalized.includes('token 无效');
}
