// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import type { AdAccountOption, AutomationConfig } from '../../shared/types.js';
import { useAdAccounts } from './useAdAccounts.js';

function AdAccountsHarness({ setBusy = () => undefined }: { setBusy?(value: boolean): void } = {}) {
  const [config, setConfig] = useState<AutomationConfig>(defaultAutomationConfig());
  const selectedIds = config.targetAccountIds ?? [];
  const accounts = useAdAccounts({
    config,
    selectedAccountIds: selectedIds,
    setConfig,
    setBusy,
    setStatus: () => undefined,
    appendExecutionLog: () => undefined,
    resetExecutionState: () => undefined,
    isCockpitLocked: () => false,
    recordUserAction: () => undefined,
    isMetaApiExecutionActive: () => false
  });

  return (
    <>
      <button onClick={() => void accounts.listAdAccounts()}>查询账户</button>
      <button onClick={() => void accounts.listAdAccounts(config, { selectAccountIds: [] })}>查询但不选中</button>
      <button onClick={() => accounts.toggleTargetAccount('act_1', false)}>取消账户一</button>
      <button onClick={() => accounts.toggleTargetAccount('act_1', true)}>选择账户一</button>
      <button onClick={() => accounts.toggleTargetAccount('act_2', true)}>选择账户二</button>
      <button onClick={() => accounts.invertAdAccountSelection()}>反选</button>
      <button onClick={() => void accounts.loadSelectedAssetSummaries()}>加载已选账户</button>
      <button onClick={() => setConfig((current) => ({
        ...current,
        sourceId: `source-${selectedIds[0] ?? ''}`,
        sourceName: '当前源对象',
        sourceIdsByAccount: selectedIds[0]
          ? { ...current.sourceIdsByAccount, [selectedIds[0]]: `source-${selectedIds[0]}` }
          : current.sourceIdsByAccount,
        sourceNamesByAccount: selectedIds[0]
          ? { ...current.sourceNamesByAccount, [selectedIds[0]]: '当前源对象' }
          : current.sourceNamesByAccount
      }))}>设置源对象</button>
      <output data-testid="accounts">{accounts.accountOptions.map((account) => `${account.id}:${account.campaignCount ?? '待加载'}`).join(',')}</output>
      <output data-testid="selected">{selectedIds.join(',')}</output>
      <output data-testid="mode">{'api'}</output>
      <output data-testid="source">{config.sourceId}</output>
      <output data-testid="progress">{accounts.assetSummaryProgress ? `${accounts.assetSummaryProgress.current}/${accounts.assetSummaryProgress.total}` : ''}</output>
    </>
  );
}

describe('useAdAccounts 按需资产概览', () => {
  it('keeps accounts visible and clears previous selections when Excel requests no accounts', async () => {
    installApi({ listAdAccounts: vi.fn(async () => [{ id: 'act_1', name: 'One', account_status: 1 }]), getAdAccountAssetSummary: vi.fn() });
    render(<AdAccountsHarness />);
    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));
    await waitFor(() => expect(screen.getByTestId('selected')).toHaveTextContent('act_1'));
    await userEvent.click(screen.getByRole('button', { name: '查询但不选中' }));
    await waitFor(() => expect(screen.getByTestId('selected')).toBeEmptyDOMElement());
    expect(screen.getByTestId('accounts')).toHaveTextContent('act_1');
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, 'fbAdsAutomation');
  });

  it('查询和选择账户不加载概览，批量按钮按顺序加载全部已选账户并强制刷新', async () => {
    const listAdAccounts = vi.fn(async () => [
      { id: 'act_1', name: '账户一', account_status: 1 },
      { id: 'act_2', name: '账户二', account_status: 1 }
    ] satisfies AdAccountOption[]);
    const getAdAccountAssetSummary = vi.fn(async (_config: AutomationConfig, accountId: string) => ({
      id: accountId,
      name: '',
      campaignCount: accountId === 'act_1' ? 1 : 2,
      campaignNames: [],
      adsetCount: 0,
      adsetNames: [],
      adCount: 0,
      adNames: []
    }));
    installApi({ listAdAccounts, getAdAccountAssetSummary });
    render(<AdAccountsHarness />);

    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));
    await waitFor(() => expect(screen.getByTestId('selected')).toHaveTextContent('act_1'));
    expect(getAdAccountAssetSummary).not.toHaveBeenCalled();
    expect(screen.getByTestId('accounts')).toHaveTextContent('act_2:待加载');

    await userEvent.click(screen.getByRole('button', { name: '取消账户一' }));
    await userEvent.click(screen.getByRole('button', { name: '选择账户一' }));
    expect(getAdAccountAssetSummary).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: '选择账户二' }));
    expect(getAdAccountAssetSummary).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: '加载已选账户' }));
    await waitFor(() => expect(getAdAccountAssetSummary).toHaveBeenCalledTimes(2));
    expect(getAdAccountAssetSummary.mock.calls.map((call) => call[1])).toEqual(['act_1', 'act_2']);
    await userEvent.click(screen.getByRole('button', { name: '加载已选账户' }));
    await waitFor(() => expect(getAdAccountAssetSummary).toHaveBeenCalledTimes(4));
  });

  it('重新查询账户时清除概览缓存', async () => {
    const listAdAccounts = vi.fn(async () => [{ id: 'act_1', name: '账户一', account_status: 1 }] satisfies AdAccountOption[]);
    const getAdAccountAssetSummary = vi.fn(async (_config: AutomationConfig, accountId: string) => ({ id: accountId, name: '', campaignCount: 1 }));
    installApi({ listAdAccounts, getAdAccountAssetSummary });
    render(<AdAccountsHarness />);

    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));
    await userEvent.click(screen.getByRole('button', { name: '加载已选账户' }));
    await waitFor(() => expect(getAdAccountAssetSummary).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));
    await userEvent.click(screen.getByRole('button', { name: '加载已选账户' }));
    await waitFor(() => expect(getAdAccountAssetSummary).toHaveBeenCalledTimes(2));
  });

  it('重新查询开始后立即清除旧概览，查询失败也不恢复', async () => {
    let rejectReload: ((error: Error) => void) | undefined;
    const listAdAccounts = vi.fn()
      .mockResolvedValueOnce([{ id: 'act_1', name: '账户一', account_status: 1 }])
      .mockImplementationOnce(() => new Promise<AdAccountOption[]>((_resolve, reject) => {
        rejectReload = reject;
      }));
    installApi({
      listAdAccounts,
      getAdAccountAssetSummary: vi.fn(async () => ({
        id: 'act_1', name: '', campaignCount: 3, campaignNames: [],
        adsetCount: 0, adsetNames: [], adCount: 0, adNames: []
      }))
    });
    render(<AdAccountsHarness />);

    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));
    await userEvent.click(screen.getByRole('button', { name: '加载已选账户' }));
    await waitFor(() => expect(screen.getByTestId('accounts')).toHaveTextContent('act_1:3'));

    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));
    expect(screen.getByTestId('accounts')).toHaveTextContent('act_1:待加载');
    rejectReload?.(new Error('fetch failed'));
    await waitFor(() => expect(listAdAccounts).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('accounts')).toHaveTextContent('act_1:待加载');
  });

  it('忽略重新查询后才返回的旧概览请求', async () => {
    let resolveSummary: ((summary: AdAccountOption) => void) | undefined;
    const getAdAccountAssetSummary = vi.fn(() => new Promise<AdAccountOption>((resolve) => {
      resolveSummary = resolve;
    }));
    installApi({
      listAdAccounts: vi.fn(async () => [{ id: 'act_1', name: '账户一', account_status: 1 }]),
      getAdAccountAssetSummary
    });
    render(<AdAccountsHarness />);

    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));
    await userEvent.click(screen.getByRole('button', { name: '加载已选账户' }));
    await waitFor(() => expect(getAdAccountAssetSummary).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));

    resolveSummary?.({
      id: 'act_1', name: '', campaignCount: 9, campaignNames: [],
      adsetCount: 9, adsetNames: [], adCount: 9, adNames: []
    });
    await waitFor(() => expect(screen.getByTestId('accounts')).toHaveTextContent('act_1:待加载'));
    expect(screen.getByTestId('accounts')).not.toHaveTextContent('act_1:9');
  });

  it('概览失败时仍保留账户和选择', async () => {
    installApi({
      listAdAccounts: vi.fn(async () => [{ id: 'act_1', name: '账户一', account_status: 1 }]),
      getAdAccountAssetSummary: vi.fn(async () => { throw new Error('fetch failed'); })
    });
    render(<AdAccountsHarness />);

    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));
    await userEvent.click(screen.getByRole('button', { name: '加载已选账户' }));
    await waitFor(() => expect(screen.getByTestId('accounts')).toHaveTextContent('act_1:待加载'));
    expect(screen.getByTestId('selected')).toHaveTextContent('act_1');
  });

  it('反选当前账户且不查询资产概览', async () => {
    const getAdAccountAssetSummary = vi.fn();
    installApi({
      listAdAccounts: vi.fn(async () => [
        { id: 'act_1', name: '账户一', account_status: 1 },
        { id: 'act_2', name: '账户二', account_status: 1 }
      ]),
      getAdAccountAssetSummary
    });
    render(<AdAccountsHarness />);

    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));
    await userEvent.click(screen.getByRole('button', { name: '反选' }));
    expect(screen.getByTestId('selected')).toHaveTextContent('act_2');
    expect(getAdAccountAssetSummary).not.toHaveBeenCalled();
  });

  it('批量加载遇到错误后停止剩余账户', async () => {
    const getAdAccountAssetSummary = vi.fn()
      .mockResolvedValueOnce({ id: 'act_1', campaignCount: 1 })
      .mockRejectedValueOnce(new Error('Token 已过期'));
    installApi({
      listAdAccounts: vi.fn(async () => [
        { id: 'act_1', name: '账户一', account_status: 1 },
        { id: 'act_2', name: '账户二', account_status: 1 },
        { id: 'act_3', name: '账户三', account_status: 1 }
      ]),
      getAdAccountAssetSummary
    });
    render(<AdAccountsHarness />);

    await userEvent.click(screen.getByRole('button', { name: '查询账户' }));
    await userEvent.click(screen.getByRole('button', { name: '选择账户二' }));
    await userEvent.click(screen.getByRole('button', { name: '反选' }));
    await userEvent.click(screen.getByRole('button', { name: '反选' }));
    await userEvent.click(screen.getByRole('button', { name: '加载已选账户' }));
    await waitFor(() => expect(getAdAccountAssetSummary).toHaveBeenCalledTimes(2));
    expect(getAdAccountAssetSummary.mock.calls.map((call) => call[1])).toEqual(['act_1', 'act_2']);
  });

});

function installApi(api: { listAdAccounts: ReturnType<typeof vi.fn>; getAdAccountAssetSummary: ReturnType<typeof vi.fn> }) {
  type TestProgress = {
    requestId: string; current: number; total: number; accountId: string;
    phase: 'started' | 'completed'; summary?: AdAccountOption;
  };
  const progressListeners = new Set<(progress: TestProgress) => void>();
  Object.defineProperty(window, 'fbAdsAutomation', {
    configurable: true,
    value: {
      ...api,
      onAdAccountAssetSummaryProgress: (listener: (progress: TestProgress) => void) => {
        progressListeners.add(listener);
        return () => progressListeners.delete(listener);
      },
      getAdAccountAssetSummaries: async (config: AutomationConfig, accountIds: string[], requestId: string) => {
        const summaries: AdAccountOption[] = [];
        for (const [index, accountId] of accountIds.entries()) {
          const progress = { requestId, current: index + 1, total: accountIds.length, accountId };
          progressListeners.forEach((listener) => listener({ ...progress, phase: 'started' }));
          const summary = await api.getAdAccountAssetSummary(config, accountId);
          summaries.push(summary);
          progressListeners.forEach((listener) => listener({ ...progress, phase: 'completed', summary }));
        }
        return summaries;
      }
    }
  });
}
