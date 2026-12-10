import { excelAutoSelectAccountIds } from '../../../shared/excelBatch.js';
import { DEFAULT_CREATE_AD_NAMES } from '../../../shared/defaultConfig.js';
import { resolveExcelPages } from '../../../shared/excelPageResolution.js';
import type {
  AdAccountOption,
  AutomationConfig,
  ConfigProfile,
  CopyInteractionMode,
  CreateAdApiAssets,
  InitialStatus,
  OperationMode,
  ProxyLatencyReport,
  SavedRuleTemplate,
  SourceObjectOption,
  SourceType
} from '../../../shared/types.js';
import type { FacebookAuthorizationPanelProps } from '../../FacebookAuthorizationPanel.js';
import { Section } from '../../components/Section.js';
import type { ProxySelectValue } from '../../hooks/useProxySettings.js';
import type { RulePublicationMode, RuleTemplateFrameState } from '../../ruleTemplateUi.js';
import { MetaApiAccountPicker } from '../account/AccountPicker.js';
import { SourceMappingEditor } from '../account/SourceMappingEditor.js';

import { CopyObjectControls } from '../copy/CopyObjectControls.js';
import { CreatedResultsCopyAction } from './CreatedResultsCopyAction.js';
import type { CreatedResultsCopySummary } from './applyCreatedResultsToCopy.js';

import { CreateAdControls } from '../createAd/CreateAdControls.js';
import { ExcelBatchSection } from '../createAd/ExcelBatchSection.js';
import { ProxySettingsSection } from '../proxy/ProxySettingsSection.js';
import { RuleTemplateFrame } from '../rules/RuleTemplateFrame.js';
import { BudgetScheduleSection } from '../settings/BudgetScheduleSection.js';
import { ExecutionModeSection } from '../settings/ExecutionModeSection.js';
import { MetaMarketingApiSection } from '../settings/MetaMarketingApiSection.js';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SelectInput } from '../../components/FormControls.js';

export function CockpitPanel({
  accountOptions,
  authorization,
  busy,
  onExcelBusyChange,
  cockpitLocked,
  config,
  createdResultsCopySummary,
  listAdAccounts,
  listSourceObjects,
  profiles,
  proxyLatency,
  proxyTesting,
  proxyTypeValue,
  ruleAdvancedOpen,
  ruleFrame,
  savedRuleTemplates,
  selectedAccountIds,
  selectedProfileId,
  selectedSavedRuleId,
  sourceObjectsByAccount,
  onAccountSelectAll,
  onAccountInvertSelection,
  onApplyCreatedResultsToCopy,
  onConfigChange,
  onOperatorSelect,
  onAddAuthorizationProfile,
  onRemoveAuthorizationProfile,
  onProfileChange,
  onProfileSave,
  onProxyChange,
  onProxyHostBlur,
  onProxyTest,
  onProxyTypeChange,
  onRuleCreate,
  onRulePublicationModeChange,
  onRuleTemplateChange,
  onSavedRuleChange,
  onSourceMappingChange,
  onSourceTypeChange,
  onTargetAccountToggle,
  onToggleRuleAdvanced
}: {
  accountOptions: AdAccountOption[];
  authorization: FacebookAuthorizationPanelProps;
  busy: boolean;
  onExcelBusyChange?(busy: boolean): void;
  cockpitLocked: boolean;
  config: AutomationConfig;
  createdResultsCopySummary: CreatedResultsCopySummary;
  listAdAccounts(options?: import('../../hooks/useAdAccounts.js').ListAdAccountsOptions): Promise<AdAccountOption[]>;
  listSourceObjects(): Promise<void>;
  profiles: ConfigProfile[];
  proxyLatency: ProxyLatencyReport | null;
  proxyTesting: boolean;
  proxyTypeValue: ProxySelectValue;
  ruleAdvancedOpen: boolean;
  ruleFrame: RuleTemplateFrameState;
  savedRuleTemplates: SavedRuleTemplate[];
  selectedAccountIds: string[];
  selectedProfileId: string;
  selectedSavedRuleId: string;
  sourceObjectsByAccount: Record<string, SourceObjectOption[]>;
  onAccountSelectAll(): void;
  onAccountInvertSelection(): void;
  onApplyCreatedResultsToCopy(): void;
  onConfigChange(patch: Partial<AutomationConfig>): void;
  onOperatorSelect?(profileId: string, importId: string, operatorId: string): Promise<void>;
  onAddAuthorizationProfile?(bmId: string, displayName: string): Promise<void>;
  onRemoveAuthorizationProfile?(id: string): Promise<void>;
  onProfileChange(profileId: string): void;
  onProfileSave(): void;
  onProxyChange(patch: Partial<AutomationConfig['proxy']>): void;
  onProxyHostBlur(value: string): void;
  onProxyTest(): void;
  onProxyTypeChange(value: string): void;
  onRuleCreate(): void;
  onRulePublicationModeChange(value: RulePublicationMode): void;
  onRuleTemplateChange(patch: Partial<AutomationConfig['ruleTemplate']>): void;
  onSavedRuleChange(value: string): void;
  onSourceMappingChange(accountId: string, patch: { sourceName?: string; sourceId?: string }): void;
  onSourceTypeChange(value: SourceType): void;
  onTargetAccountToggle(accountId: string, checked: boolean): void;
  onToggleRuleAdvanced(): void;
}) {
  const { t } = useTranslation();
  const [operatorSession, setOperatorSession] = useState<import('../../../shared/excelBatch.js').ExcelImportSession | null>(null);
  const [operatorSwitchBusy, setOperatorSwitchBusy] = useState(false);
  const [operatorError, setOperatorError] = useState('');
  const en = t('common.query') === 'Query';
  const [authProfileError, setAuthProfileError] = useState('');
  const [authorizationUsers, setAuthorizationUsers] = useState<import('../../../shared/authorizationProfiles.js').AuthorizationProfilesView['profiles']>([]);
  useEffect(() => {
    let active = true;
    if (!window.fbAdsAutomation.loadAuthorizationProfiles) return;
    void window.fbAdsAutomation.loadAuthorizationProfiles().then(view => {
      if (active) setAuthorizationUsers(view.profiles);
    }).catch(error => { if (active) setAuthProfileError(String(error)); });
    return () => { active = false; };
  }, [config.authorizationProfileId, config.facebookUserName, config.accessToken, operatorSwitchBusy]);
  const copyNames = useRef({ campaignName: '', adsetName: '', adName: '' });
  const createAdNames = useRef<Pick<AutomationConfig, 'campaignName' | 'adsetName' | 'adName'>>({ ...DEFAULT_CREATE_AD_NAMES });
  const [createAdApiAssets, setCreateAdApiAssets] = useState<CreateAdApiAssets>({
    account: { id: '', name: '' },
    pages: [],
    pixels: [],
    targetMaterials: []
  });
  const [materialAssetsByAccount, setMaterialAssetsByAccount] = useState<Record<string, CreateAdApiAssets>>({});
  const [queryingCreateAdApiAssets, setQueryingCreateAdApiAssets] = useState(false);
  const [assetQueryStatus, setAssetQueryStatus] = useState('');

  const currentTarget = useRef(config.createAdApi.targetAccountId);
  currentTarget.current = config.createAdApi.targetAccountId;
  const [assetError, setAssetError] = useState('');
  const [pagesByUser, setPagesByUser] = useState<Record<string, import('../../../shared/types.js').FacebookPageAsset[]>>({});
  const [pageQueryUser, setPageQueryUser] = useState('');
  const [pageErrors, setPageErrors] = useState<Record<string, string>>({});
  function selectUserPage(user: string, pageId: string) {
    const rows = excelAccountRows.filter(row => row.userName === user);
    const accounts = { ...config.createAdAccounts };
    for (const row of rows) {
      const saved = accounts[row.accountId];
      accounts[row.accountId] = { targetPixelId: '', materials: [], currency: '', timezone: '', ...saved, targetPageId: pageId };
    }
    const primary = rows.some(row => row.accountId === config.createAdApi.targetAccountId);
    onConfigChange({ createAdAccounts: accounts, ...(primary ? { pageId, createAdApi: { ...config.createAdApi, targetPageId: pageId } } : {}) });
  }
  async function queryUserPages(user: string) {
    if (pageQueryUser) return;
    setPageQueryUser(user); onExcelBusyChange?.(true);
    setPageErrors(current => ({ ...current, [user]: '' }));
    try {
      const pages = await window.fbAdsAutomation.queryExcelUserPages({ importId: config.excelImportId, userName: user, settings: config });
      setPagesByUser(current => ({ ...current, [user]: pages }));
      const accountIds = [...new Set(excelAccountRows.filter(row => row.userName === user
        && selectedAccountIds.some(id => id.replace(/^act_/, '') === row.accountId.replace(/^act_/, ''))).map(row => row.accountId))];
      const errors: string[] = [];
      for (const [index, accountId] of accountIds.entries()) {
        setAssetQueryStatus(`${t('common.querying')} ${index + 1}/${accountIds.length}: ${accountId.replace(/^act_/, '')}`);
        try {
          const materials = await window.fbAdsAutomation.queryAccountMaterials({ accountId, settings: config });
          setMaterialAssetsByAccount(current => ({ ...current, [accountId]: {
            ...(current[accountId] ?? { account: { id: accountId, name: '' }, pages: [], pixels: [] }),
            targetMaterials: materials
          } }));
        } catch (error) { errors.push(`${accountId.replace(/^act_/, '')}：${String(error)}`); }
      }
      if (errors.length) setPageErrors(current => ({ ...current, [user]: errors.join('；') }));
    } catch (error) { setPageErrors(current => ({ ...current, [user]: String(error) })); }
    finally { setPageQueryUser(''); setAssetQueryStatus(''); onExcelBusyChange?.(false); }
  }
  const [excelBusy, setExcelBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [excelAccountRows, setExcelAccountRows] = useState<import('../../../shared/excelBatch.js').ExcelAccountRow[]>([]);
  const [excelAccountsOnly, setExcelAccountsOnly] = useState(false);
  const visibleAccounts = excelAccountsOnly && config.operationMode === 'create-ad'
    ? accountOptions.filter(account => excelAccountRows.some(row => row.accountId.replace(/^act_/, '') === account.id.replace(/^act_/, '')))
    : accountOptions;
  function selectVisibleAccounts(invert: boolean) {
    const visibleIds = new Set(visibleAccounts.map(account => account.id));
    const next = [
      ...selectedAccountIds.filter(id => !visibleIds.has(id)),
      ...visibleAccounts.filter(account => !invert || !selectedAccountIds.includes(account.id)).map(account => account.id)
    ];
    onConfigChange({ targetAccountIds: next, accountId: next[0] ?? '' });
    syncCreateAdPrimaryAccount(next);
  }
  const excelPagesByAccount = useRef(new Map<string, { id: string; name: string }>());
  useEffect(() => {
    setCreateAdApiAssets({ account: { id: '', name: '' }, pages: [], pixels: [], targetMaterials: [] });
    setMaterialAssetsByAccount({});
    setAssetError('');
  }, [config.createAdApi.targetAccountId]);
  async function queryCreateAdApiAssets(): Promise<void> {
    const target = config.createAdApi.targetAccountId;
    setAssetError('');
    setQueryingCreateAdApiAssets(true);
    try {
      const accountIds = [...new Set((config.targetAccountIds.length ? config.targetAccountIds : [target]).filter(Boolean))];
      const results: Array<[string, CreateAdApiAssets]> = [];
      for (const [index, accountId] of accountIds.entries()) {
        const accountName = accountOptions.find(account => account.id.replace(/^act_/, '') === accountId.replace(/^act_/, ''))?.name
          || accountId.replace(/^act_/, '');
        setAssetQueryStatus(`${t('common.querying')} ${index + 1}/${accountIds.length}: ${accountName}`);
        const result = await window.fbAdsAutomation.listCreateAdApiAssets({
          ...config,
          accountId,
          createAdApi: { ...config.createAdApi, targetAccountId: accountId }
        });
        if (currentTarget.current !== target) return;
        results.push([accountId, result]);
        setMaterialAssetsByAccount(previous => ({ ...previous, [accountId]: result }));
        if (accountId === target) setCreateAdApiAssets(result);
        setAssetQueryStatus(`${t('common.queried')} ${index + 1}/${accountIds.length}`);
      }
      const primaryResult = results.find(([accountId]) => accountId === target)?.[1] ?? results[0]?.[1];
      if (!primaryResult) return;
      setMaterialAssetsByAccount(Object.fromEntries(results));
      setCreateAdApiAssets(primaryResult);
      const result = primaryResult;
      const imported = excelAccountRows.find(row => row.accountId === target);
      const canResolve = imported && (!config.createAdApi.targetPageId || config.createAdApi.targetPageId === imported.pageId);
      const resolution = canResolve ? resolveExcelPages([imported], result.pages) : undefined;
      const resolved = resolution?.rows[0];
      if (resolution?.pagePermissionIssues.length) setAssetError(resolution.pagePermissionIssues[0]!.message);
      if (resolved) excelPagesByAccount.current.set(target, { id: resolved.pageId, name: resolved.pageName });
      onConfigChange({ currency: result.account.currency ?? '', timezone: result.account.timezone_name ?? '',
        ...(resolved ? {
          pageId: resolved.pageId,
          createAdApi: { ...config.createAdApi, targetPageId: resolved.pageId },
          createAdAccounts: { ...config.createAdAccounts, [target]: {
            accountName: result.account.name,
            currency: result.account.currency ?? '', timezone: result.account.timezone_name ?? '',
            targetPageId: resolved.pageId, targetPixelId: config.createAdApi.targetPixelId, materials: config.createAdApi.materials
          } }
        } : {})
      });
    } catch (error) {
      if (currentTarget.current === target) setAssetError(error instanceof Error ? error.message : t('status.genericFailure'));
    } finally {
      setQueryingCreateAdApiAssets(false);
      setAssetQueryStatus('');
    }
  }

  function syncCreateAdPrimaryAccount(accountIds: string[]): void {
    if (config.operationMode !== 'create-ad') return;
    const primary = accountIds[0] ?? '';
    if (primary === config.createAdApi.targetAccountId) return;
    const account = accountOptions.find(item => item.id === primary);
    const saved = config.createAdAccounts[primary];
    onConfigChange({
      accountId: primary,
      pageId: config.excelImportId ? saved?.targetPageId ?? '' : config.createAdApi.targetPageId,
      createAdApi: {
        ...config.createAdApi,
        targetAccountId: primary,
        targetPageId: config.excelImportId ? saved?.targetPageId ?? '' : config.createAdApi.targetPageId,
        targetPixelId: saved?.targetPixelId ?? '',
        materials: saved?.materials ?? []
      },
      currency: account?.currency ?? saved?.currency ?? '',
      timezone: account?.timezone_name ?? saved?.timezone ?? ''
    });
  }

  async function selectExcelAccounts(rows = excelAccountRows, queriedAccounts?: AdAccountOption[]): Promise<AdAccountOption[]> {
    excelPagesByAccount.current.clear();
    const userPages = new Map<string, { id: string; name: string }>();
    for (const row of rows) {
      if (row.pageId && !userPages.has(row.userName)) userPages.set(row.userName, { id: row.pageId, name: row.pageName });
    }
    for (const row of rows) {
      const page = userPages.get(row.userName);
      if (page) excelPagesByAccount.current.set(row.accountId, page);
    }
    const ids = excelAutoSelectAccountIds(rows);
    const accounts = await listAdAccounts({ selectAccountIds: ids, ...(queriedAccounts ? { queriedAccounts } : {}) });
    const selected = accounts.filter(account => ids.some(id => id.replace(/^act_/, '') === account.id.replace(/^act_/, '')));
    const first = selected[0];
    const saved = first ? config.createAdAccounts[first.id] : undefined;
    if (!first) onConfigChange({ accountId: '', targetAccountIds: [], pageId: '',
      createAdApi: { ...config.createAdApi, targetAccountId: '', targetPageId: '', targetPixelId: '', materials: [] } });
    if (first) onConfigChange({
      createAdAccounts: Object.fromEntries(selected.map(account => [account.id, {
        accountName: account.name,
        currency: account.currency ?? '', timezone: account.timezone_name ?? '',
        targetPageId: excelPagesByAccount.current.get(account.id)?.id ?? '',
        targetPixelId: config.createAdAccounts[account.id]?.targetPixelId ?? '',
        materials: config.createAdAccounts[account.id]?.materials ?? []
      }])),
      accountId: first.id,
      targetAccountIds: selected.map(account => account.id),
      pageId: excelPagesByAccount.current.get(first.id)?.id ?? '',
      createAdApi: {
        ...config.createAdApi,
        targetAccountId: first.id,
        targetPageId: excelPagesByAccount.current.get(first.id)?.id ?? '',
        targetPixelId: saved?.targetPixelId ?? '',
        materials: saved?.materials ?? []
      },
      currency: first.currency ?? '', timezone: first.timezone_name ?? ''
    });
    return accounts;
  }

  return (
    <aside className="config-pane" aria-disabled={cockpitLocked}>
      <fieldset className="config-lock-fieldset" disabled={cockpitLocked || excelBusy || uploadBusy}>
        <ExecutionModeSection
          profiles={profiles}
          selectedProfileId={selectedProfileId}
          onProfileChange={onProfileChange}
          onProfileSave={onProfileSave}
        />

          <MetaMarketingApiSection
            authorization={authorization}
            config={config}
            onConfigChange={onConfigChange}
            headerAction={onAddAuthorizationProfile ?
              <div className="facebook-authorization-actions authorization-user-actions">
                <SelectInput
                  label={en ? 'Select user' : '选择用户'}
                  value={config.authorizationProfileId}
                  options={[
                    { value: '', label: en ? 'Select user' : '选择用户', disabled: true },
                    ...authorizationUsers.map((user, index) => ({ value: user.id,
                      label: user.facebookUserName || `${en ? 'New user' : '新用户'} ${index + 1}` }))
                  ]}
                  disabled={!onOperatorSelect || busy || cockpitLocked || excelBusy || uploadBusy || queryingCreateAdApiAssets || operatorSwitchBusy || authorization.serverOAuthWaiting}
                  onChange={id => {
                    if (!onOperatorSelect) return;
                    setOperatorSwitchBusy(true);
                    setAuthProfileError('');
                    void onOperatorSelect(id, config.excelImportId, config.excelOperatorId)
                      .catch(error => setAuthProfileError(String(error)))
                      .finally(() => setOperatorSwitchBusy(false));
                  }}
                />
                <button type="button"
                  disabled={busy || cockpitLocked || excelBusy || uploadBusy || queryingCreateAdApiAssets || operatorSwitchBusy || authorization.serverOAuthWaiting}
                  onClick={() => {
                    setOperatorSwitchBusy(true);
                    setAuthProfileError('');
                    void onAddAuthorizationProfile('', '').catch(error => setAuthProfileError(String(error)))
                      .finally(() => setOperatorSwitchBusy(false));
                  }}>{en ? 'Add user' : '增加用户'}</button>
              </div>
              : undefined}
            extraContent={authProfileError && <p role="alert" className="create-ad-inspection-message create-ad-inspection-error">{authProfileError}</p>}
          />
        <Section title={t('cockpit.operationMode')}>
          <SelectInput
            label={t('cockpit.mode')}
            value={config.operationMode}
            options={[
              { label: t('cockpit.createAds'), value: 'create-ad' },
              { label: t('cockpit.copyAds'), value: 'copy' }
            ]}
            onChange={(operationMode) => {
              const currentNames = {
                campaignName: config.campaignName,
                adsetName: config.adsetName,
                adName: config.adName
              };
              if (config.operationMode === 'create-ad') {
                createAdNames.current = currentNames;
              } else {
                copyNames.current = currentNames;
              }
              const targetNames =
                operationMode === 'create-ad' ? createAdNames.current : copyNames.current;
              onConfigChange({
                operationMode: operationMode as OperationMode,
                ...targetNames,
                ...(operationMode === 'create-ad' ? { createRules: false, copyCount: 1 } : {})
              });
            }}
          />
          <CreatedResultsCopyAction
            summary={createdResultsCopySummary}
            disabled={busy}
            onApply={onApplyCreatedResultsToCopy}
          />
        </Section>
      </fieldset>
      {config.operationMode === 'create-ad' && <ExcelBatchSection
        {...(onOperatorSelect ? { onSessionImported: async (session: import('../../../shared/excelBatch.js').ExcelImportSession) => {
          await onOperatorSelect('', session.importId, '');
          setPagesByUser({}); setPageErrors({});
          const result = await window.fbAdsAutomation.queryExcelImport({ importId: session.importId, settings: config });
          setOperatorSession(session); setExcelAccountRows(result.rows);
          await selectExcelAccounts(result.rows, result.accounts);
          return result;
        } } : {})}
        authorizedUserName={config.facebookUserName}
        disabled={cockpitLocked || uploadBusy || (busy && !excelBusy) || queryingCreateAdApiAssets}
        onImportedAccounts={rows => {
          setExcelAccountRows(rows);
          setExcelAccountsOnly(true);
          excelPagesByAccount.current = new Map(rows.filter(row => row.pageId || row.pageName).map(row => [row.accountId, { id: row.pageId, name: row.pageName }]));
        }}
        onBusyChange={value => { setExcelBusy(value); onExcelBusyChange?.(value); }}
        onMatchedAccounts={async rows => {
          const pages = await window.fbAdsAutomation.listPages(config);
          const resolution = resolveExcelPages(rows, pages);
          setExcelAccountRows(resolution.rows);
          const accounts = await selectExcelAccounts(resolution.rows);
          return { accounts, ...resolution };
        }} />}
      <fieldset className="config-lock-fieldset" disabled={cockpitLocked || excelBusy || uploadBusy}>
        <Section title={t('cockpit.adAccounts')}>
          <MetaApiAccountPicker
            accounts={visibleAccounts}
            selectedIds={selectedAccountIds}
            onQuery={() => {
              setExcelAccountsOnly(false);
              void listAdAccounts(config.excelImportId ? { selectAccountIds: excelAutoSelectAccountIds(excelAccountRows) } : {}).then(accounts => {
                const retained = selectedAccountIds.filter(id => accounts.some(account => account.id === id));
                const eligible = new Set(excelAutoSelectAccountIds(excelAccountRows));
                const ids = config.excelImportId ? accounts.filter(account => eligible.has(account.id)).map(account => account.id)
                  : retained.length ? retained : accounts[0] ? [accounts[0].id] : [];
                const first = accounts.find(account => account.id === ids[0]);
                syncCreateAdPrimaryAccount(ids);
                if (first && config.operationMode === 'create-ad') onConfigChange({ currency: first.currency ?? '', timezone: first.timezone_name ?? '' });
              });
            }}
            onToggle={(accountId, checked) => {
              onTargetAccountToggle(accountId, checked);
              if (config.operationMode !== 'create-ad') return;
              const next = checked
                ? [...selectedAccountIds, accountId]
                : selectedAccountIds.filter(id => id !== accountId);
              syncCreateAdPrimaryAccount(next);
            }}
            onSelectAll={() => {
              if (excelAccountsOnly && config.operationMode === 'create-ad') { selectVisibleAccounts(false); return; }
              onAccountSelectAll();
              syncCreateAdPrimaryAccount(accountOptions.map(account => account.id));
            }}
            onInvertSelection={() => {
              if (excelAccountsOnly && config.operationMode === 'create-ad') { selectVisibleAccounts(true); return; }
              const selected = new Set(selectedAccountIds);
              const next = accountOptions.filter(account => !selected.has(account.id)).map(account => account.id);
              onAccountInvertSelection();
              syncCreateAdPrimaryAccount(next);
            }}
            hasExcelAccounts={config.operationMode === 'create-ad' && excelAccountRows.length > 0}
            onSelectExcelAccounts={() => setExcelAccountsOnly(true)}
            excelAccountsOnly={excelAccountsOnly && config.operationMode === 'create-ad'}
            busy={busy}
          />
        </Section>

        <Section
          title={config.operationMode === 'create-ad' ? t('cockpit.createAd') : t('cockpit.copyObjects')}
          headerAction={config.operationMode === 'create-ad' ? (
            <button
              type="button"
              className="create-ad-query-button"
              disabled={
                busy
                || queryingCreateAdApiAssets || Boolean(pageQueryUser)
                || !config.createAdApi.targetAccountId
              }
              onClick={() => void queryCreateAdApiAssets()}
            >
              {queryingCreateAdApiAssets ? t('status.working') : (en ? 'Account assets' : '查询账户资产')}
            </button>
          ) : undefined}
        >
          {config.operationMode === 'create-ad' ? (
            <>
            {assetError ? <p role="alert" className="create-ad-inspection-message">{assetError}</p> : null}
            {assetQueryStatus ? <p role="status" className="create-ad-inspection-message">{assetQueryStatus}</p> : null}
            <CreateAdControls
              pageControls={config.excelImportId ? <>{[...new Set(excelAccountRows.map(row => row.userName))].map(user => {
                const rows = excelAccountRows.filter(row => row.userName === user);
                const first = rows[0]!;
                const value = config.createAdAccounts[first.accountId]?.targetPageId ?? '';
                const pages = pagesByUser[user] ?? rows.filter(row => row.pageId).map(row => ({ id: row.pageId, name: row.pageName, tasks: ['ADVERTISE'] }));
                const options = [...new Map(pages.map(page => [page.id, { value: page.id, label: `${page.name} · ${page.id}`, disabled: !page.tasks.includes('ADVERTISE') }])).values()];
                if (value && !options.some(option => option.value === value)) options.push({ value, label: value, disabled: false });
                return <div key={user}>
                  <div className="user-page-controls">
                    <SelectInput label={`${t('copy.targetPage')} · ${user}`} value={value}
                      options={[{ value: '', label: t('copy.targetPage') }, ...options]}
                      disabled={busy || Boolean(pageQueryUser)} onChange={id => selectUserPage(user, id)} />
                    <button type="button" className="create-ad-query-button" disabled={busy || Boolean(pageQueryUser)}
                      onClick={() => void queryUserPages(user)}>{pageQueryUser === user ? t('common.querying') : t('common.query')}</button>
                  </div>
                  {pageErrors[user] && <p role="alert" className="create-ad-inspection-message create-ad-inspection-error">{pageErrors[user]}</p>}
                </div>;
              })}</> : undefined}
              onUploadBusyChange={value => { setUploadBusy(value); onExcelBusyChange?.(value); }}
              config={config}
              onConfigChange={onConfigChange}
              apiAssets={createAdApiAssets}
              materialAssetsByAccount={materialAssetsByAccount}
              accountOptions={accountOptions}
              apiAssetsLoading={queryingCreateAdApiAssets}
              importedPageName={excelPagesByAccount.current.get(config.createAdApi.targetAccountId)?.name ?? ''}
            />
            </>
          ) : (
            <>
              <SourceMappingEditor
                accounts={accountOptions}
                selectedIds={selectedAccountIds}
                sourceObjectsByAccount={sourceObjectsByAccount}
                config={config}
                onChange={onSourceMappingChange}
                onQuery={listSourceObjects}
                queryEnabled={true}
                busy={busy}
              />
              <CopyObjectControls
                config={config}
                onSourceTypeChange={onSourceTypeChange}
                onInitialStatusChange={(initialStatus: InitialStatus) => onConfigChange({ initialStatus })}
                onCopyCountChange={(copyCount) => onConfigChange({ copyCount })}
                onCopyInteractionModeChange={(copyInteractionMode: CopyInteractionMode) =>
                  onConfigChange({ copyInteractionMode })}
                onNameChange={(patch) => onConfigChange(patch)}
                onCreativeEnhancementsChange={(enabled) => {
                  onConfigChange({
                    enableRequiredCreativeEnhancements: enabled,
                    enableAdvancedCreativeEnhancements: enabled
                  });
                }}
                onConfigChange={onConfigChange}
              />
            </>
          )}
        </Section>

        <BudgetScheduleSection config={config} onConfigChange={onConfigChange} />

        <Section title={t('cockpit.ruleTemplate')}>
          <RuleTemplateFrame
            config={config}
            frame={ruleFrame}
            savedRuleTemplates={savedRuleTemplates}
            selectedSavedRuleId={selectedSavedRuleId}
            advancedOpen={ruleAdvancedOpen}
            onSavedRuleChange={onSavedRuleChange}
            onToggleAdvanced={onToggleRuleAdvanced}
            onRulePublicationModeChange={onRulePublicationModeChange}
            onRuleTemplateChange={onRuleTemplateChange}
            onCreate={onRuleCreate}
          />
        </Section>
        <ProxySettingsSection
          config={config}
          proxyLatency={proxyLatency}
          proxyTesting={proxyTesting}
          proxyTypeValue={proxyTypeValue}
          onProxyChange={onProxyChange}
          onProxyHostBlur={onProxyHostBlur}
          onProxyTypeChange={onProxyTypeChange}
          onTestProxy={onProxyTest}
        />
      </fieldset>
      {cockpitLocked ? <div className="config-lock-overlay" aria-hidden="true" /> : null}
    </aside>
  );
}
