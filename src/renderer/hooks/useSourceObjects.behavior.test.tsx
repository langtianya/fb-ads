// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import type { AutomationConfig, SourceObjectOption, SourceType } from '../../shared/types.js';
import { useSourceObjects } from './useSourceObjects.js';

function SourceObjectsHarness() {
  const [config, setConfig] = useState<AutomationConfig>({
    ...defaultAutomationConfig(),
    sourceType: 'campaign',
    targetAccountIds: ['act_1']
  });
  const sourceObjects = useSourceObjects({
    config,
    selectedAccountIds: ['act_1'],
    setConfig,
    setBusy: () => undefined,
    setStatus: () => undefined,
    appendExecutionLog: () => undefined,
    resetExecutionState: () => undefined,
    isCockpitLocked: () => false,
    recordUserAction: () => undefined
  });

  return (
    <>
      <button onClick={() => void sourceObjects.listSourceObjects()}>查询</button>
      <button onClick={() => sourceObjects.selectSourceType('campaign')}>广告系列</button>
      <button onClick={() => sourceObjects.selectSourceType('adset')}>广告组</button>
      <button onClick={() => {
        const first = sourceObjects.sourceObjectsByAccount.act_1?.[0];
        if (first) sourceObjects.patchAccountSource('act_1', { sourceId: first.id, sourceName: first.name });
      }}>选择第一个</button>
      <output data-testid="level">{config.sourceType}</output>
      <output data-testid="objects">{sourceObjects.sourceObjectsByAccount.act_1?.map((item) => item.name).join(',') ?? ''}</output>
      <output data-testid="selection">{config.sourceName}|{config.sourceId}</output>
    </>
  );
}

describe('useSourceObjects 分层缓存', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, 'fbAdsAutomation');
  });

  it('Meta API 模式切换层级后恢复各层查询列表和选择', async () => {
    installSourceObjectMock({
      campaign: [{ id: 'campaign-1', name: '系列一' }],
      adset: [{ id: 'adset-1', name: '广告组一' }]
    });
    render(<SourceObjectsHarness />);

    await userEvent.click(screen.getByRole('button', { name: '查询' }));
    await waitFor(() => expect(screen.getByTestId('objects')).toHaveTextContent('系列一'));
    await userEvent.click(screen.getByRole('button', { name: '选择第一个' }));
    expect(screen.getByTestId('selection')).toHaveTextContent('系列一|campaign-1');

    await userEvent.click(screen.getByRole('button', { name: '广告组' }));
    expect(screen.getByTestId('objects')).toBeEmptyDOMElement();
    await userEvent.click(screen.getByRole('button', { name: '查询' }));
    await waitFor(() => expect(screen.getByTestId('objects')).toHaveTextContent('广告组一'));
    await userEvent.click(screen.getByRole('button', { name: '选择第一个' }));

    await userEvent.click(screen.getByRole('button', { name: '广告系列' }));
    expect(screen.getByTestId('objects')).toHaveTextContent('系列一');
    expect(screen.getByTestId('selection')).toHaveTextContent('系列一|campaign-1');

    await userEvent.click(screen.getByRole('button', { name: '广告组' }));
    expect(screen.getByTestId('objects')).toHaveTextContent('广告组一');
    expect(screen.getByTestId('selection')).toHaveTextContent('广告组一|adset-1');
  });

});

function installSourceObjectMock(objects: Record<SourceType, SourceObjectOption[]>) {
  Object.defineProperty(window, 'fbAdsAutomation', {
    configurable: true,
    value: {
      listSourceObjects: vi.fn(async (_config: AutomationConfig, _accountId: string, sourceType: SourceType) => objects[sourceType])
    }
  });
}
