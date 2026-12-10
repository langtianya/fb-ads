// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../../shared/defaultConfig.js';
import type { AutomationConfig } from '../../../shared/types.js';
import { createTaskPreview } from '../../../main/domain/taskPlanner.js';
import { useConfigProfiles } from '../../hooks/useConfigProfiles.js';
import { CockpitPanel } from './CockpitPanel.js';
import i18n from '../../i18n/index.js';

const noop = () => undefined;
const accounts = [1, 2, 3].map(id => ({ id: `act_${id}`, name: `Account ${id}`, currency: 'USD', timezone_name: 'Asia/Shanghai' }));
const pages = [{ id: '111', name: 'Shared Page', tasks: ['ADVERTISE'] }, { id: '222', name: 'Old Page', tasks: ['ADVERTISE'] }];
let state: ReturnType<typeof useConfigProfiles>;

function Harness({ locked = false }: { locked?: boolean }) {
  state = useConfigProfiles({ isCockpitLocked: () => locked, resetExecutionState: noop, setStatus: noop });
  const { config, patchConfig } = state;
  return <CockpitPanel
    config={config} onConfigChange={patchConfig} accountOptions={accounts}
    selectedAccountIds={config.targetAccountIds} busy={false} cockpitLocked={locked}
    authorization={{ authorizationMode: 'access-token', accessToken: '', serverOAuthConfigured: false,
      serverOAuthAuthorizationUrl: '', serverOAuthWaiting: false, appConfigured: true, appError: '',
      status: 'disconnected', facebookUserName: '', expiresAt: '', busy: false, onSelectMode: noop,
      onAccessTokenChange: noop, onSaveAccessToken: noop, onLogin: noop, onServerLogin: noop,
      onCopyServerOAuthAuthorizationUrl: noop, onRefresh: noop, onLogout: noop,
      onListPermissions: noop, onListBusinesses: noop, onListPages: noop }}
    createdResultsCopySummary={{ accountCount: 0, createdResultCount: 0, firstObjectId: '', label: '' }}
    listAdAccounts={async () => accounts} listSourceObjects={async () => undefined}
    profiles={[]} proxyLatency={null} proxyTesting={false} proxyTypeValue="http" ruleAdvancedOpen={false}
    ruleFrame={state.ruleFrame} savedRuleTemplates={[]} selectedProfileId="" selectedSavedRuleId=""
    sourceObjectsByAccount={{}} onAccountSelectAll={() => patchConfig({ targetAccountIds: accounts.map(a => a.id) })}
    onAccountInvertSelection={noop} onApplyCreatedResultsToCopy={noop} onProfileChange={noop}
    onProfileSave={noop} onProxyChange={noop} onProxyHostBlur={noop} onProxyTest={noop}
    onProxyTypeChange={noop} onRuleCreate={noop} onRulePublicationModeChange={noop}
    onRuleTemplateChange={noop} onSavedRuleChange={noop} onSourceMappingChange={noop}
    onSourceTypeChange={noop} onToggleRuleAdvanced={noop}
    onTargetAccountToggle={(id, checked) => patchConfig({ targetAccountIds: checked
      ? [...config.targetAccountIds, id] : config.targetAccountIds.filter(value => value !== id) })}
  />;
}

function initialConfig(): AutomationConfig {
  return { ...defaultAutomationConfig(), operationMode: 'create-ad', accessToken: 'test',
    accountId: 'act_1', targetAccountIds: ['act_1', 'act_2'], pageId: '222',
    campaignName: 'Campaign', adsetName: 'Set', adName: 'Ad', startTime: '2099-01-01T12:00',
    createAdSalesWebsiteUrl: 'https://example.com', currency: 'USD', timezone: 'Asia/Shanghai',
    createAdApi: { targetAccountId: 'act_1', targetPageId: '222', targetPixelId: 'pixel-1', format: 'single',
      materials: [{ kind: 'image', id: 'hash-1' }] },
    createAdAccounts: Object.fromEntries(accounts.map((account, i) => [account.id, {
      accountName: account.name, currency: i === 1 ? 'PHP' : 'USD', timezone: 'Asia/Shanghai',
      targetPageId: '222', targetPixelId: `pixel-${i + 1}`, materials: [{ kind: 'image', id: `hash-${i + 1}` }]
    }])) };
}

beforeEach(() => {
  window.fbAdsAutomation = {
    loadLocalStartupConfig: vi.fn().mockResolvedValue({}), loadConfigProfiles: vi.fn().mockResolvedValue([]),
    loadSavedRuleTemplates: vi.fn().mockResolvedValue([]), getFacebookAppStatus: vi.fn().mockResolvedValue({ configured: true }),
    listCreateAdApiAssets: vi.fn(async (config: AutomationConfig) => ({
      account: accounts.find(a => a.id === config.createAdApi.targetAccountId), pages, pixels: [], targetMaterials: []
    }))
  } as unknown as typeof window.fbAdsAutomation;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); Reflect.deleteProperty(window, 'fbAdsAutomation'); });

async function setup(language = 'zh-CN') {
  await i18n.changeLanguage(language);
  const view = render(<Harness />);
  await waitFor(() => expect(state.startupFacebookState).not.toBeNull());
  act(() => state.setConfig(initialConfig()));
  return view;
}

async function queryAssets() {
  const button = screen.getAllByRole('button', { name: i18n.t('common.query') }).find(item => item.classList.contains('create-ad-query-button'))!;
  fireEvent.click(button);
  await waitFor(() => expect(button).not.toBeDisabled());
}

describe('shared Facebook Page across selected accounts', () => {
  it.each(['zh-CN', 'en-US'])('changes every selected account and preserves other assets in %s', async language => {
    await setup(language);
    await queryAssets();
    const original = structuredClone(state.config.createAdAccounts);
    const selector = screen.getByLabelText(i18n.t('copy.targetPage'));
    selector.focus();
    expect(selector).toHaveFocus();
    fireEvent.change(selector, { target: { value: '111' } });
    for (const id of ['act_1', 'act_2']) {
      expect(state.config.createAdAccounts[id]).toEqual({ ...original[id], targetPageId: '111' });
    }
    expect(state.config.createAdAccounts.act_3).toEqual(original.act_3);
    const preview = createTaskPreview(state.config);
    expect(preview.validationErrors).toEqual([]);
    expect(preview.tasks.map(task => task.createAdContext)).toEqual([
      expect.objectContaining({ targetAccountId: 'act_1', targetPageId: '111', targetPixelId: 'pixel-1', materials: [{ kind: 'image', id: 'hash-1' }] }),
      expect.objectContaining({ targetAccountId: 'act_2', targetPageId: '111', targetPixelId: 'pixel-2', materials: [{ kind: 'image', id: 'hash-2' }] })
    ]);
    fireEvent.change(selector, { target: { value: '' } });
    expect(createTaskPreview(state.config).tasks).toEqual([]);
    expect(state.config.createAdAccounts.act_2?.targetPageId).toBe('');
  });

  it('keeps the Page when adding accounts, replacing the first account and querying again', async () => {
    await setup();
    await queryAssets();
    fireEvent.change(screen.getByLabelText(i18n.t('copy.targetPage')), { target: { value: '111' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Account 3 / act_3' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Account 1 / act_1' }));
    expect(state.config.createAdApi).toMatchObject({ targetAccountId: 'act_2', targetPageId: '111', targetPixelId: 'pixel-2' });
    await queryAssets();
    expect(screen.getByLabelText(i18n.t('copy.targetPage'))).toHaveValue('111');
    expect(createTaskPreview(state.config).tasks.map(task => task.pageId)).toEqual(['111', '111']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Account 2 / act_2' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Account 3 / act_3' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Account 1 / act_1' }));
    expect(state.config.createAdApi.targetPageId).toBe('111');
  });

  it('locks the Page during asset loading, retains it on error and respects the cockpit lock', async () => {
    const view = await setup();
    let reject!: (error: Error) => void;
    vi.mocked(window.fbAdsAutomation.listCreateAdApiAssets).mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    fireEvent.click(screen.getAllByRole('button', { name: i18n.t('common.query') }).find(item => item.classList.contains('create-ad-query-button'))!);
    expect(screen.getByLabelText(i18n.t('copy.targetPage'))).toBeDisabled();
    await act(async () => reject(new Error('Query failed')));
    expect(screen.getByRole('alert')).toHaveTextContent('Query failed');
    expect(screen.getByLabelText(i18n.t('copy.targetPage'))).toHaveValue('222');
    expect(screen.getByLabelText(i18n.t('copy.targetPage'))).toBeEnabled();
    view.rerender(<Harness locked />);
    expect(screen.getByLabelText(i18n.t('copy.targetPage'))).toBeDisabled();
  });
});
