// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import type { FacebookPageAsset, FacebookPageDetails } from '../../shared/types.js';
import { classifyPageDetailsQueryError, classifyPageQueryError, usePages } from './usePages.js';

afterEach(() => {
  Reflect.deleteProperty(window, 'fbAdsAutomation');
});

describe('usePages', () => {
  it('switches to Pages, stores results, and selects an available Page', async () => {
    const pageData: FacebookPageAsset[] = [{
      id: 'page-1',
      name: 'Test Page',
      tasks: ['ADVERTISE', 'ANALYZE']
    }];
    const listPages = vi.fn().mockResolvedValue(pageData);
    Object.defineProperty(window, 'fbAdsAutomation', {
      configurable: true,
      value: { listPages }
    });
    const setActiveTab = vi.fn();
    const setBusy = vi.fn();
    const setStatus = vi.fn();
    const appendExecutionLog = vi.fn();
    const { result } = renderHook(() => usePages({
      config: { ...defaultAutomationConfig(), accessToken: 'TOKEN' },
      setBusy,
      setStatus,
      appendExecutionLog,
      setActiveTab,
      isCockpitLocked: () => false
    }));

    await act(async () => {
      await result.current.listPages();
    });
    act(() => {
      result.current.selectPage('page-1');
    });

    expect(setActiveTab).toHaveBeenCalledWith('pages');
    expect(listPages).toHaveBeenCalledTimes(1);
    expect(result.current.pages).toEqual(pageData);
    expect(result.current.pagesLoaded).toBe(true);
    expect(result.current.pagesError).toBeNull();
    expect(result.current.selectedPageId).toBe('page-1');
    expect(setBusy).toHaveBeenNthCalledWith(1, true);
    expect(setBusy).toHaveBeenLastCalledWith(false);
  });

  it('keeps empty and missing-token states explicit', async () => {
    const listPages = vi.fn().mockResolvedValue([]);
    Object.defineProperty(window, 'fbAdsAutomation', {
      configurable: true,
      value: { listPages }
    });
    const setStatus = vi.fn();
    const { result, rerender } = renderHook(
      ({ accessToken }) => usePages({
        config: { ...defaultAutomationConfig(), accessToken },
        setBusy: vi.fn(),
        setStatus,
        appendExecutionLog: vi.fn(),
        setActiveTab: vi.fn(),
        isCockpitLocked: () => false
      }),
      { initialProps: { accessToken: 'TOKEN' } }
    );

    await act(async () => {
      await result.current.listPages();
    });
    expect(result.current.pages).toEqual([]);
    expect(result.current.pagesLoaded).toBe(true);
    expect(result.current.pagesError).toBeNull();
    expect(setStatus).toHaveBeenLastCalledWith('未查询到当前用户管理的 Facebook Page');

    rerender({ accessToken: '' });
    await act(async () => {
      await result.current.listPages();
    });
    expect(result.current.pagesError?.kind).toBe('token');
    expect(listPages).toHaveBeenCalledTimes(1);
  });

  it('loads profile details for an available Page and clears them when Pages are reloaded', async () => {
    const pageData: FacebookPageAsset[] = [{
      id: 'page-1',
      name: 'Test Page',
      tasks: ['ADVERTISE']
    }];
    const details: FacebookPageDetails = {
      id: 'page-1',
      name: 'Test Page',
      category: 'Business service',
      pictureUrl: 'https://images.example.test/page.jpg',
      link: 'https://www.facebook.com/test-page'
    };
    const listPages = vi.fn().mockResolvedValue(pageData);
    const getPageDetails = vi.fn().mockResolvedValue(details);
    Object.defineProperty(window, 'fbAdsAutomation', {
      configurable: true,
      value: { listPages, getPageDetails }
    });
    const setActiveTab = vi.fn();
    const setStatus = vi.fn();
    const { result } = renderHook(() => usePages({
      config: { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN' },
      setBusy: vi.fn(),
      setStatus,
      appendExecutionLog: vi.fn(),
      setActiveTab,
      isCockpitLocked: () => false
    }));

    await act(async () => {
      await result.current.listPages();
    });
    await act(async () => {
      await result.current.getPageDetails('page-1');
    });

    expect(getPageDetails).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'USER_TOKEN' }), 'page-1');
    expect(result.current.pageDetails).toEqual(details);
    expect(result.current.pageDetailsError).toBeNull();
    expect(result.current.pageDetailsLoadingPageId).toBe('');
    expect(setActiveTab).toHaveBeenLastCalledWith('pages');
    expect(setStatus).toHaveBeenLastCalledWith('Page 资料查询完成：Test Page (page-1)');

    await act(async () => {
      await result.current.listPages();
    });
    expect(result.current.pageDetails).toBeNull();
  });

  it('rejects Page details outside the loaded list without calling the API', async () => {
    const getPageDetails = vi.fn();
    Object.defineProperty(window, 'fbAdsAutomation', {
      configurable: true,
      value: { getPageDetails }
    });
    const { result } = renderHook(() => usePages({
      config: { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN' },
      setBusy: vi.fn(),
      setStatus: vi.fn(),
      appendExecutionLog: vi.fn(),
      setActiveTab: vi.fn(),
      isCockpitLocked: () => false
    }));

    await act(async () => {
      await result.current.getPageDetails('page-unknown');
    });

    expect(getPageDetails).not.toHaveBeenCalled();
    expect(result.current.pageDetailsError?.kind).toBe('unavailable');
  });

  it('classifies permission, token, and pagination failures for product errors', () => {
    expect(classifyPageQueryError('code=200; missing pages_show_list').kind).toBe('permission');
    expect(classifyPageQueryError('OAuth access token has expired; code=190').kind).toBe('token');
    expect(classifyPageQueryError('Page 列表分页查询失败（第 2 页）').kind).toBe('pagination');
    expect(classifyPageDetailsQueryError('code=200; missing pages_read_engagement').kind).toBe('permission');
    expect(classifyPageDetailsQueryError('OAuth access token has expired; code=190').kind).toBe('token');
    expect(classifyPageDetailsQueryError('当前授权用户无法访问 Page page-1').kind).toBe('unavailable');
    expect(classifyPageDetailsQueryError('Page Access Token 列表分页查询失败（第 2 页）').kind).toBe('pagination');
    expect(classifyPageDetailsQueryError('Page Access Token 列表查询失败：普通业务错误').kind).toBe('other');
    expect(classifyPageDetailsQueryError('无法连接 Meta API：连接超时，请检查代理是否可用或当前网络能否访问 Facebook').kind).toBe('network');
    expect(classifyPageQueryError('无法连接 Meta API：连接超时，请检查代理是否可用或当前网络能否访问 Facebook').kind).toBe('network');
  });

  it('removes Electron wrappers and shows the same network error as the API panel', async () => {
    const networkMessage = '无法连接 Meta API：连接超时，请检查代理是否可用或当前网络能否访问 Facebook';
    const pageData: FacebookPageAsset[] = [{ id: 'page-1', name: 'Test Page', tasks: ['ADVERTISE'] }];
    Object.defineProperty(window, 'fbAdsAutomation', {
      configurable: true,
      value: {
        listPages: vi.fn().mockResolvedValue(pageData),
        getPageDetails: vi.fn().mockRejectedValue(new Error(
          `Error invoking remote method 'automation:get-page-details': Error: ${networkMessage}`
        ))
      }
    });
    const setStatus = vi.fn();
    const appendExecutionLog = vi.fn();
    const { result } = renderHook(() => usePages({
      config: { ...defaultAutomationConfig(), accessToken: 'USER_TOKEN' },
      setBusy: vi.fn(),
      setStatus,
      appendExecutionLog,
      setActiveTab: vi.fn(),
      isCockpitLocked: () => false
    }));

    await act(async () => { await result.current.listPages(); });
    await act(async () => { await result.current.getPageDetails('page-1'); });

    expect(result.current.pageDetailsError).toEqual({ kind: 'network', detail: networkMessage });
    expect(setStatus).toHaveBeenLastCalledWith(`Page 资料查询失败：${networkMessage}`);
    expect(appendExecutionLog).toHaveBeenLastCalledWith('error', `Facebook Page 资料查询失败：${networkMessage}`);
  });
});
