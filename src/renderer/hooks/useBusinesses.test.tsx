// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import type { BusinessPortfolio } from '../../shared/types.js';
import { classifyBusinessQueryError, useBusinesses } from './useBusinesses.js';

afterEach(() => {
  Reflect.deleteProperty(window, 'fbAdsAutomation');
});

describe('useBusinesses', () => {
  it('switches to Businesses immediately and stores successful results', async () => {
    const resultData: BusinessPortfolio[] = [{
      id: 'bm-1',
      name: 'Test BM',
      verificationStatus: 'verified',
      adAccounts: []
    }];
    const listBusinesses = vi.fn().mockResolvedValue(resultData);
    Object.defineProperty(window, 'fbAdsAutomation', {
      configurable: true,
      value: { listBusinesses }
    });
    const setActiveTab = vi.fn();
    const setBusy = vi.fn();
    const setStatus = vi.fn();
    const appendExecutionLog = vi.fn();
    const { result } = renderHook(() => useBusinesses({
      config: { ...defaultAutomationConfig(), accessToken: 'TOKEN' },
      setBusy,
      setStatus,
      appendExecutionLog,
      setActiveTab,
      isCockpitLocked: () => false
    }));

    await act(async () => {
      await result.current.listBusinesses();
    });

    expect(setActiveTab).toHaveBeenCalledWith('businesses');
    expect(listBusinesses).toHaveBeenCalledTimes(1);
    expect(result.current.businesses).toEqual(resultData);
    expect(result.current.businessesLoaded).toBe(true);
    expect(result.current.businessesError).toBeNull();
    expect(setBusy).toHaveBeenNthCalledWith(1, true);
    expect(setBusy).toHaveBeenLastCalledWith(false);
  });

  it('keeps an explicit empty result instead of treating it as an API log-only outcome', async () => {
    Object.defineProperty(window, 'fbAdsAutomation', {
      configurable: true,
      value: { listBusinesses: vi.fn().mockResolvedValue([]) }
    });
    const setStatus = vi.fn();
    const { result } = renderHook(() => useBusinesses({
      config: { ...defaultAutomationConfig(), accessToken: 'TOKEN' },
      setBusy: vi.fn(),
      setStatus,
      appendExecutionLog: vi.fn(),
      setActiveTab: vi.fn(),
      isCockpitLocked: () => false
    }));

    await act(async () => {
      await result.current.listBusinesses();
    });

    expect(result.current.businesses).toEqual([]);
    expect(result.current.businessesLoaded).toBe(true);
    expect(result.current.businessesError).toBeNull();
    expect(setStatus).toHaveBeenLastCalledWith('未查询到可访问的 Business 商务资产');
  });

  it('classifies permission, token, and pagination failures for product errors', () => {
    expect(classifyBusinessQueryError('code=200; missing business_management').kind).toBe('permission');
    expect(classifyBusinessQueryError('OAuth access token has expired; code=190').kind).toBe('token');
    expect(classifyBusinessQueryError('Owned 广告账户分页查询失败（第 2 页）').kind).toBe('pagination');
  });
});
