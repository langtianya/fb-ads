// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import type { AutomationConfig } from '../../shared/types.js';
import { useFacebookAuthorization } from './useFacebookAuthorization.js';

function AuthorizationHarness({ clearAdAccounts }: { clearAdAccounts: () => void }) {
  const [config, setConfig] = useState<AutomationConfig>({
    ...defaultAutomationConfig(), facebookOAuthWorkerUrl: 'https://oauth.example.test'
  });
  const authorization = useFacebookAuthorization({
    config,
    setConfig,
    setBusy: () => undefined,
    setStatus: () => undefined,
    appendExecutionLog: () => undefined,
    resetExecutionState: () => undefined,
    isCockpitLocked: () => false,
    recordUserAction: () => undefined,
    clearAdAccounts,
    clearSourceObjects: () => undefined,
    clearBusinesses: () => undefined,
    clearPages: () => undefined
  });

  return (
    <>
      <button onClick={() => authorization.selectAuthorizationMode('access-token')}>切换授权</button>
      <button onClick={() => authorization.patchAccessToken('NEW_TOKEN')}>修改 Token</button>
      <button onClick={() => authorization.authorizeWithFacebookServer()}>生成链接</button>
      <button onClick={() => authorization.resetFacebookAuthorizationSession()}>切换用户</button>
      <output data-testid="link">{authorization.serverOAuthAuthorizationUrl}</output>
      <output data-testid="waiting">{String(authorization.serverOAuthWaiting)}</output>
    </>
  );
}

describe('useFacebookAuthorization 账户缓存失效', () => {
  it('切换用户清除旧授权链接和等待状态，新用户可以重新生成链接', async () => {
    installAuthorizationApi();
    render(<AuthorizationHarness clearAdAccounts={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: '生成链接' }));
    expect(screen.getByTestId('link').textContent).toBe('https://oauth.example.test/login');
    expect(screen.getByTestId('waiting').textContent).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: '切换用户' }));
    expect(screen.getByTestId('link').textContent).toBe('');
    expect(screen.getByTestId('waiting').textContent).toBe('false');
    await userEvent.click(screen.getByRole('button', { name: '生成链接' }));
    expect(screen.getByTestId('waiting').textContent).toBe('true');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, 'fbAdsAutomation');
  });

  it('切换授权方式时清除广告账户和资产概览', async () => {
    installAuthorizationApi();
    const clearAdAccounts = vi.fn();
    render(<AuthorizationHarness clearAdAccounts={clearAdAccounts} />);

    await userEvent.click(screen.getByRole('button', { name: '切换授权' }));
    expect(clearAdAccounts).toHaveBeenCalledTimes(1);
  });

  it('修改 Access Token 时清除广告账户和资产概览', async () => {
    installAuthorizationApi();
    const clearAdAccounts = vi.fn();
    render(<AuthorizationHarness clearAdAccounts={clearAdAccounts} />);

    await userEvent.click(screen.getByRole('button', { name: '修改 Token' }));
    expect(clearAdAccounts).toHaveBeenCalledTimes(1);
  });
});

function installAuthorizationApi() {
  Object.defineProperty(window, 'fbAdsAutomation', {
    configurable: true,
    value: {
      createFacebookServerOAuthLink: async () => ({
        success: true, authorizationUrl: 'https://oauth.example.test/login', state: 'test-state'
      }),
      onFacebookServerOAuthResult: () => () => undefined
    }
  });
}
