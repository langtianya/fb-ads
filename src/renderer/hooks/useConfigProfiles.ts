import { useEffect, useState } from 'react';
import { defaultAutomationConfig, DEFAULT_CREATE_AD_NAMES } from '../../shared/defaultConfig.js';
import type {
  AutomationConfig,
  ConfigProfile,
  FacebookAppStatus,
  LocalStartupConfig,
  SavedRuleTemplate
} from '../../shared/types.js';
import {
  buildRuleTemplateFrameState,
  type RulePublicationMode
} from '../ruleTemplateUi.js';

interface UseConfigProfilesOptions {
  isCockpitLocked(): boolean;
  resetExecutionState(options?: { preserveLogs?: boolean }): void;
  setStatus(message: string): void;
}

export interface StartupFacebookState {
  localConfig: LocalStartupConfig;
  facebookAppStatus: FacebookAppStatus;
}

export function useConfigProfiles({
  isCockpitLocked,
  resetExecutionState,
  setStatus
}: UseConfigProfilesOptions) {
  const [config, setConfig] = useState<AutomationConfig>(() => ({
    ...defaultAutomationConfig(),
    ...DEFAULT_CREATE_AD_NAMES,
    operationMode: 'create-ad',
    createAdObjective: 'engagement',
    createAdConversionLocation: 'instagram-or-facebook',
    createAdPerformanceGoal: 'page-likes',
    enableAdvancedCreativeEnhancements: false,
    enableRequiredCreativeEnhancements: false,
    budgetLevel: 'campaign',
    createAdSalesRegion: ['PH'],
    country: 'PH',
    timezone: 'Asia/Shanghai',
    initialStatus: 'ACTIVE',
    createRules: false
  }));
  const [profiles, setProfiles] = useState<ConfigProfile[]>([]);
  const [savedRuleTemplates, setSavedRuleTemplates] = useState<SavedRuleTemplate[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState('');
  const [selectedSavedRuleId, setSelectedSavedRuleId] = useState('');
  const [ruleAdvancedOpen, setRuleAdvancedOpen] = useState(false);
  const [startupFacebookState, setStartupFacebookState] = useState<StartupFacebookState | null>(null);
  const ruleFrame = buildRuleTemplateFrameState(config);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      window.fbAdsAutomation.loadLocalStartupConfig(),
      window.fbAdsAutomation.loadConfigProfiles(),
      window.fbAdsAutomation.loadSavedRuleTemplates(),
      window.fbAdsAutomation.getFacebookAppStatus()
      , window.fbAdsAutomation.loadAuthorizationProfiles()
    ]).then(([localConfig, loadedProfiles, loadedRuleTemplates, facebookAppStatus, authorizationProfiles]) => {
      if (!mounted) {
        return;
      }

      setProfiles(loadedProfiles);
      setSavedRuleTemplates(loadedRuleTemplates);
      setStartupFacebookState({ localConfig, facebookAppStatus });
      const {
        metaApp: _metaApp,
        externalGraphApi: _externalGraphApi,
        ...runtimeLocalConfig
      } = localConfig;

      setConfig((current) => ({
        ...current,
        ...runtimeLocalConfig,
        ...(authorizationProfiles.selected ?? {}),
        authorizationProfileId: authorizationProfiles.selectedId,
        operationMode: 'create-ad',
        createAdObjective: 'engagement',
        createAdConversionLocation: 'instagram-or-facebook',
        createAdPerformanceGoal: 'page-likes',
        createAdCallToAction: 'LIKE_PAGE',
        enableAdvancedCreativeEnhancements: false,
        enableRequiredCreativeEnhancements: false,
        budgetLevel: 'campaign',
        createAdSalesRegion: ['PH'],
        country: 'PH',
        timezone: 'Asia/Shanghai',
        initialStatus: 'ACTIVE',
        createRules: false,
        proxy: localConfig.proxy ? { ...current.proxy, ...localConfig.proxy } : current.proxy
      }));
    });

    return () => {
      mounted = false;
    };
  }, []);

  async function saveCurrentProfile() {
    if (isCockpitLocked()) {
      return;
    }

    const saved = await window.fbAdsAutomation.saveConfigProfile(config);
    const loadedProfiles = await window.fbAdsAutomation.loadConfigProfiles();
    setProfiles(loadedProfiles);
    setSelectedProfileId(saved.id);
    setStatus(`已保存配置：${saved.name}`);
  }

  async function saveCurrentRuleTemplate() {
    if (isCockpitLocked()) {
      return;
    }

    if (!config.ruleTemplate.name.trim()) {
      setStatus('请填写规则名称');
      return;
    }

    try {
      const saved = await window.fbAdsAutomation.saveRuleTemplate(config.ruleTemplate);
      const loadedRuleTemplates = await window.fbAdsAutomation.loadSavedRuleTemplates();
      setSavedRuleTemplates(loadedRuleTemplates);
      setSelectedSavedRuleId(saved.id);
      setConfig((current) => ({
        ...current,
        ruleTemplate: saved.template
      }));
      setStatus('规则已保存到软件，执行任务后才会创建到 Facebook');
    } catch (error) {
      setStatus(`保存规则失败：${readErrorMessage(error)}`);
    }
  }

  function patchConfig(patch: Partial<AutomationConfig>) {
    if (isCockpitLocked()) {
      return;
    }

    setConfig((current) => {
      const next = { ...current, ...patch };
      if (next.operationMode === 'create-ad' && next.createAdApi.targetAccountId) {
        next.createAdAccounts = {
          ...next.createAdAccounts,
          [next.createAdApi.targetAccountId]: {
            ...next.createAdAccounts[next.createAdApi.targetAccountId],
            currency: next.currency, timezone: next.timezone,
            targetPageId: next.createAdApi.targetPageId,
            targetPixelId: next.createAdApi.targetPixelId,
            materials: next.createAdApi.materials
          }
        };
        next.pageId = next.createAdApi.targetPageId;
        for (const id of next.excelImportId ? [] : next.targetAccountIds) {
          const account = next.createAdAccounts[id];
          if (account) next.createAdAccounts[id] = { ...account, targetPageId: next.createAdApi.targetPageId };
        }
        if (patch.createAdApi?.format === 'single') {
          next.createAdAccounts = Object.fromEntries(Object.entries(next.createAdAccounts)
            .map(([id, account]) => [id, { ...account, materials: account.materials.slice(0, 1) }]));
        }
      }
      return next;
    });
    resetExecutionState({ preserveLogs: true });
  }

  function selectProfile(profileId: string): boolean {
    if (isCockpitLocked()) {
      return false;
    }

    setSelectedProfileId(profileId);
    const profile = profiles.find((item) => item.id === profileId);
    if (!profile) {
      return false;
    }

    const defaults = defaultAutomationConfig();
    setConfig({
      ...defaults,
      ...profile.config,
      authorizationProfileId: config.authorizationProfileId,
      excelImportId: config.excelImportId,
      excelOperatorId: config.excelOperatorId,
      authorizationMode: config.authorizationMode,
      accessToken: config.accessToken,
      accessTokenExpiresAt: config.accessTokenExpiresAt,
      facebookUserId: config.facebookUserId,
      facebookUserName: config.facebookUserName,
      facebookOAuthWorkerUrl: config.facebookOAuthWorkerUrl,
      proxy: { ...defaults.proxy, ...profile.config.proxy },
      ruleTemplate: { ...defaults.ruleTemplate, ...profile.config.ruleTemplate },
      executionMode: 'live',
      deepCopy: false
    });
    const matchingRule = savedRuleTemplates.find((item) =>
      item.id === profile.config.ruleTemplate.id || item.name === profile.config.ruleTemplate.name
    );
    setSelectedSavedRuleId(matchingRule?.id ?? '');
    resetExecutionState();
    setStatus(`已切换配置：${profile.name}`);
    return true;
  }

  function patchRuleTemplate(patch: Partial<AutomationConfig['ruleTemplate']>) {
    if (isCockpitLocked()) {
      return;
    }

    setSelectedSavedRuleId('');
    setConfig((current) => ({
      ...current,
      ruleTemplate: { ...current.ruleTemplate, ...patch }
    }));
    resetExecutionState();
  }

  function changeRulePublicationMode(mode: RulePublicationMode) {
    if (isCockpitLocked()) {
      return;
    }

    setSelectedSavedRuleId('');
    setConfig((current) => ({
      ...current,
      createRules: mode !== 'local_only',
      ruleTemplate: {
        ...current.ruleTemplate,
        enabled: mode === 'facebook_enabled'
      }
    }));
    resetExecutionState();
  }

  function selectSavedRuleTemplate(ruleId: string) {
    if (isCockpitLocked()) {
      return;
    }

    setSelectedSavedRuleId(ruleId);

    if (!ruleId) {
      const defaults = defaultAutomationConfig();
      setConfig((current) => ({
        ...current,
        ruleTemplate: defaults.ruleTemplate
      }));
      resetExecutionState();
      setStatus('已切换为新建规则');
      return;
    }

    const savedRule = savedRuleTemplates.find((item) => item.id === ruleId);
    if (!savedRule) {
      return;
    }

    setConfig((current) => ({
      ...current,
      createRules: true,
      ruleTemplate: savedRule.template
    }));
    resetExecutionState();
    setStatus(`已加载规则：${savedRule.name}`);
  }

  return {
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
  };
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : '未知错误';
}
