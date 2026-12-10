import { useEffect, useState } from 'react';
import { resolveTargetAccountIds } from '../../shared/sourceMapping.js';
import type { CustomMetaApiRequest } from '../../shared/types.js';
import type { WorkspaceToolbarAction } from '../workspaceToolbarUi.js';
import { useAdAccounts, type ListAdAccountsOptions } from './useAdAccounts.js';
import { useAutomationExecution } from './useAutomationExecution.js';
import { useBusinesses } from './useBusinesses.js';
import { useConfigProfiles } from './useConfigProfiles.js';
import { useCreatedResultsCopy } from './useCreatedResultsCopy.js';
import { useFacebookAuthorization } from './useFacebookAuthorization.js';
import { useMetaApiDebug } from './useMetaApiDebug.js';
import { usePages } from './usePages.js';
import { useProxySettings } from './useProxySettings.js';
import { hasRequiredSourceObjects, useSourceObjects } from './useSourceObjects.js';

export function useAppController() {
  const { metaApiDebugEntries, externalGraphApiStatus, clearMetaApiDebugEntries } = useMetaApiDebug();
  const [status, setStatus] = useState('等待配置');
  const [excelBusy, setExcelBusy] = useState(false);
  const {
    changeRulePublicationMode,
    config,
    patchConfig,
    patchRuleTemplate,
    profiles,
    ruleAdvancedOpen,
    ruleFrame,
    saveCurrentProfile,
    saveCurrentRuleTemplate,
    savedRuleTemplates,
    selectProfile,
    selectSavedRuleTemplate,
    selectedProfileId,
    selectedSavedRuleId,
    setConfig,
    setRuleAdvancedOpen,
    startupFacebookState
  } = useConfigProfiles({
    isCockpitLocked,
    resetExecutionState: resetCurrentExecutionState,
    setStatus
  });

  const selectedAccountIds = resolveTargetAccountIds(config);
  const sourceObjectsReady = config.operationMode === 'create-ad'
    ? selectedAccountIds.length > 0
    : hasRequiredSourceObjects(config, selectedAccountIds);
  const {
    activeTab,
    appendExecutionLog,
    busy,
    executing,
    isWorkspaceActionDisabled,
    logs,
    preview,
    report,
    resetExecutionState,
    runWorkspaceAction,
    setActiveTab,
    setBusy,
    workspaceActions,
    workspaceTabs
  } = useAutomationExecution({
    config,
    sourceObjectsReady,

    setStatus
  });
  const cockpitLocked = executing;
  const {
    applyCreatedResultsToCopy,
    createdResultsCopySummary
  } = useCreatedResultsCopy({
    results: report.results,
    setConfig,
    setStatus,
    isCockpitLocked,
    recordUserAction
  });
  const {
    parseProxyHostInput,
    patchProxy,
    proxyLatency,
    proxyTesting,
    proxyTypeValue,
    selectProxyType,
    testProxy
  } = useProxySettings({
    config,
    setConfig,
    setStatus,
    appendExecutionLog,
    resetExecutionState,
    isCockpitLocked
  });
  const {
    accountOptions,
    assetSummaryLoadingAccountId,
    assetSummaryProgress,
    clearAdAccounts,
    listAdAccounts,
    invertAdAccountSelection,
    loadSelectedAssetSummaries,
    selectAllAdAccounts,
    toggleTargetAccount
  } = useAdAccounts({
    config,
    selectedAccountIds,
    setConfig,
    setBusy,
    setStatus,
    appendExecutionLog,
    resetExecutionState,
    isCockpitLocked,
    recordUserAction,
    isMetaApiExecutionActive: () => executing
  });
  const {
    businesses,
    businessesError,
    businessesLoaded,
    clearBusinesses,
    listBusinesses
  } = useBusinesses({
    config,
    setBusy,
    setStatus,
    appendExecutionLog,
    setActiveTab,
    isCockpitLocked
  });
  const {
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
  } = usePages({
    config,
    setBusy,
    setStatus,
    appendExecutionLog,
    setActiveTab,
    isCockpitLocked
  });
  const {
    clearSourceObjects,
    listSourceObjects,
    patchAccountSource,
    selectSourceType,
    sourceObjectsByAccount
  } = useSourceObjects({
    config,
    selectedAccountIds,
    setConfig,
    setBusy,
    setStatus,
    appendExecutionLog,
    resetExecutionState,
    isCockpitLocked,
    recordUserAction
  });
  const {
    applyFacebookStartupState,
    resetFacebookAuthorizationSession,
    authorizeWithFacebook,
    authorizeWithFacebookServer,
    clearFacebookAuthorization,
    copyServerOAuthAuthorizationUrl,
    facebookAppConfigured,
    facebookAppError,
    patchAccessToken,
    refreshFacebookAuthorization,
    resolvedFacebookAuthStatus,
    saveAccessTokenAuthorization,
    selectAuthorizationMode,
    serverOAuthAuthorizationUrl,
    serverOAuthConfigured,
    serverOAuthWaiting
  } = useFacebookAuthorization({
    config,
    setConfig,
    setBusy,
    setStatus,
    appendExecutionLog,
    resetExecutionState,
    isCockpitLocked,
    recordUserAction,
    clearAdAccounts,
    clearSourceObjects,
    clearBusinesses,
    clearPages
  });

  useEffect(() => {
    if (!startupFacebookState) {
      return;
    }

    applyFacebookStartupState(startupFacebookState.localConfig, startupFacebookState.facebookAppStatus);
  }, [startupFacebookState]);

  function recordUserAction(action: string, details: Record<string, unknown> = {}) {
    void window.fbAdsAutomation.logUserAction({ action, details }).catch(() => undefined);
  }

  function isCockpitLocked(): boolean {
    if (cockpitLocked) {
      setStatus('任务执行中，左侧驾驶舱已锁定');
      return true;
    }

    return false;
  }

  function resetCurrentExecutionState(options?: { preserveLogs?: boolean }) {
    resetExecutionState(options);
  }

  async function selectOperator(profileId: string, importId: string, operatorId: string) {
    if (busy || executing || serverOAuthWaiting || assetSummaryLoadingAccountId) throw new Error('请等待当前操作完成');
    const view = profileId ? await window.fbAdsAutomation.selectAuthorizationProfile(profileId)
      : await window.fbAdsAutomation.loadAuthorizationProfiles();
    resetFacebookAuthorizationSession();
    clearAdAccounts(); clearSourceObjects(); clearBusinesses(); clearPages(); clearMetaApiDebugEntries();
    resetExecutionState();
    setConfig(current => ({ ...current,
      authorizationProfileId: view.selectedId, excelImportId: importId, excelOperatorId: operatorId,
      authorizationMode: view.selected?.authorizationMode ?? 'facebook-server',
      accessToken: view.selected?.accessToken ?? '', accessTokenExpiresAt: view.selected?.accessTokenExpiresAt ?? '',
      facebookUserId: view.selected?.facebookUserId ?? '', facebookUserName: view.selected?.facebookUserName ?? '',
      accountId: '', targetAccountIds: [], pageId: '', pixelId: '', sourceId: '', sourceName: '',
      sourceIdsByAccount: {}, sourceNamesByAccount: {}, createAdAccounts: {},
      createAdApi: { ...current.createAdApi, targetAccountId: '', targetPageId: '', targetPixelId: '', materials: [] }
    }));
  }
  async function addAuthorizationProfile(bmId: string, displayName: string) {
    const view = await window.fbAdsAutomation.addAuthorizationProfile(bmId, displayName);
    await selectOperator(view.selectedId, config.excelImportId, config.excelOperatorId);
  }
  async function removeAuthorizationProfile(id: string) {
    const view = await window.fbAdsAutomation.removeAuthorizationProfile(id);
    if (id === config.authorizationProfileId) await selectOperator(view.selectedId, config.excelImportId, config.excelOperatorId);
  }

  async function listPermissions() {
    if (isCockpitLocked()) return;
    setActiveTab('logs');
    if (!config.accessToken.trim()) {
      setStatus('权限查询失败：请先完成 Facebook 授权');
      appendExecutionLog('error', '权限查询失败：缺少 Facebook Access Token');
      return;
    }
    setBusy(true);
    setStatus('正在查询当前 Access Token 的权限');
    appendExecutionLog('info', '开始查询当前 Access Token 的全部权限');
    try {
      const permissions = await window.fbAdsAutomation.listPermissions(config);
      const grantedCount = permissions.filter((item) => item.status === 'granted').length;
      const summary = permissions.map((item) => `${item.permission}: ${item.status}`).join('；');
      setStatus(`权限查询完成：${grantedCount}/${permissions.length} 项已授权`);
      appendExecutionLog('success', permissions.length > 0
        ? `当前权限（${permissions.length} 项）：${summary}`
        : '当前 Token 未返回任何权限');
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setStatus(`权限查询失败：${detail}`);
      appendExecutionLog('error', `当前权限查询失败：${detail}`);
    } finally {
      setBusy(false);
    }
  }

  function selectConfigProfile(profileId: string) {
    if (selectProfile(profileId)) {
      clearSourceObjects();
      clearBusinesses();
      clearPages();
    }
  }

  return {
    status,
    cockpitProps: {
      onExcelBusyChange: setExcelBusy,
      accountOptions,
      authorization: {
        authorizationMode: config.authorizationMode,
        accessToken: config.accessToken,
        serverOAuthConfigured,
        serverOAuthAuthorizationUrl,
        serverOAuthWaiting,
        appConfigured: facebookAppConfigured,
        appError: facebookAppError,
        status: resolvedFacebookAuthStatus,
        facebookUserName: config.facebookUserName,
        expiresAt: config.accessTokenExpiresAt,
        busy,
        onSelectMode: selectAuthorizationMode,
        onAccessTokenChange: patchAccessToken,
        onSaveAccessToken: saveAccessTokenAuthorization,
        onLogin: authorizeWithFacebook,
        onServerLogin: authorizeWithFacebookServer,
        onCopyServerOAuthAuthorizationUrl: copyServerOAuthAuthorizationUrl,
        onRefresh: () => {
          void refreshFacebookAuthorization('manual');
        },
        onLogout: clearFacebookAuthorization,
        onListPermissions: () => {
          void listPermissions();
        },
        onListBusinesses: () => {
          void listBusinesses();
        },
        onListPages: () => {
          void listPages();
        }
      },
      busy,
      cockpitLocked,
      config,
      createdResultsCopySummary,
      listAdAccounts: async (options: ListAdAccountsOptions = {}) => listAdAccounts(config, options),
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
      onAccountSelectAll: selectAllAdAccounts,
      onAccountInvertSelection: invertAdAccountSelection,
      onLoadAssetSummaries: () => {
        void loadSelectedAssetSummaries();
      },
      assetSummaryProgress,
      onApplyCreatedResultsToCopy: applyCreatedResultsToCopy,
      onConfigChange: patchConfig,
      onOperatorSelect: selectOperator,
      onAddAuthorizationProfile: addAuthorizationProfile,
      onRemoveAuthorizationProfile: removeAuthorizationProfile,
      onProfileChange: selectConfigProfile,
      onProfileSave: saveCurrentProfile,
      onProxyChange: patchProxy,
      onProxyHostBlur: parseProxyHostInput,
      onProxyTest: testProxy,
      onProxyTypeChange: selectProxyType,
      onRuleCreate: saveCurrentRuleTemplate,
      onRulePublicationModeChange: changeRulePublicationMode,
      onRuleTemplateChange: patchRuleTemplate,
      onSavedRuleChange: selectSavedRuleTemplate,
      onSourceMappingChange: patchAccountSource,
      onSourceTypeChange: selectSourceType,
      onTargetAccountToggle: toggleTargetAccount,
      onToggleRuleAdvanced: () => setRuleAdvancedOpen((open) => !open)
    },
    workspaceProps: {
      accounts: accountOptions,
      assetSummaryLoadingAccountId,
      businesses,
      businessesError,
      businessesLoaded,
      pages,
      pagesError,
      pagesLoaded,
      selectedPageId,
      pageDetails,
      pageDetailsError,
      pageDetailsLoadingPageId,
      facebookAuthorizationStatus: resolvedFacebookAuthStatus,
      facebookUserId: config.facebookUserId,
      facebookUserName: config.facebookUserName,
      activeTab,
      logs,
      preview,
      report,
      metaApiDebugEntries,
      externalGraphApiStatus,
      onClearMetaApiDebugEntries: clearMetaApiDebugEntries,
      onSendCustomMetaApiRequest: async (request: CustomMetaApiRequest) => {
        await window.fbAdsAutomation.sendCustomMetaApiRequest(config, request);
      },
      onLoadPageDetails: (pageId: string) => {
        void getPageDetails(pageId);
      },
      onSelectPage: selectPage,
      selectedIds: selectedAccountIds,
      tabs: workspaceTabs,
      actions: workspaceActions,
      isActionDisabled: (actionId: WorkspaceToolbarAction['id']) =>
        excelBusy || (Boolean(assetSummaryLoadingAccountId) && ['preview', 'check', 'start'].includes(actionId))
        || isWorkspaceActionDisabled(actionId),
      onAction: (actionId: WorkspaceToolbarAction['id']) => {
        if (excelBusy) return;
        if (assetSummaryLoadingAccountId && ['preview', 'check', 'start'].includes(actionId)) {
          setStatus('账户资产概览正在加载，请等待完成后再执行 Meta API 任务');
          return;
        }
        runWorkspaceAction(actionId);
      },
      onTabChange: setActiveTab
    }
  };
}
