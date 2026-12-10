import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type {
  AuthorizationMode,
  AutomationConfig,
  ExecutionLogEntry,
  FacebookAppStatus,
  FacebookOAuthStatus,
  LocalStartupConfig
} from '../../shared/types.js';
import {
  buildFacebookAuthorizationPatch,
  clearFacebookAuthorizationPatch,
  resolveFacebookAuthStatus,
  shouldAutoRefreshFacebookAuthorization
} from '../facebookAuthorizationUi.js';

interface UseFacebookAuthorizationOptions {
  config: AutomationConfig;
  setConfig: Dispatch<SetStateAction<AutomationConfig>>;
  setBusy(value: boolean): void;
  setStatus(message: string): void;
  appendExecutionLog(level: ExecutionLogEntry['level'], message: string): void;
  resetExecutionState(): void;
  isCockpitLocked(): boolean;
  recordUserAction(action: string, details?: Record<string, unknown>): void;
  clearAdAccounts(): void;
  clearSourceObjects(): void;
  clearBusinesses(): void;
  clearPages(): void;
}

export function useFacebookAuthorization({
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
}: UseFacebookAuthorizationOptions) {
  const [facebookAuthStatus, setFacebookAuthStatus] = useState<FacebookOAuthStatus>('disconnected');
  const [facebookAppConfigured, setFacebookAppConfigured] = useState(true);
  const [facebookAppError, setFacebookAppError] = useState('');
  const [serverOAuthAuthorizationUrl, setServerOAuthAuthorizationUrl] = useState('');
  const [serverOAuthState, setServerOAuthState] = useState('');
  const [serverOAuthWaiting, setServerOAuthWaiting] = useState(false);
  const autoRefreshAttemptedRef = useRef(false);
  const configRef = useRef(config);
  const serverOAuthStateRef = useRef(serverOAuthState);

  const resolvedFacebookAuthStatus = resolveFacebookAuthStatus(
    config.accessToken,
    config.accessTokenExpiresAt,
    isFacebookAuthorizationMode(config.authorizationMode) ? facebookAuthStatus : 'disconnected'
  );
  const serverOAuthConfigured = Boolean(resolveFacebookOAuthWorkerUrl(config));

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    serverOAuthStateRef.current = serverOAuthState;
  }, [serverOAuthState]);

  useEffect(() => {
    if (
      autoRefreshAttemptedRef.current ||
      !isFacebookAuthorizationMode(config.authorizationMode) ||
      !shouldAutoRefreshFacebookAuthorization(config.accessToken, config.accessTokenExpiresAt)
    ) {
      return;
    }

    autoRefreshAttemptedRef.current = true;
    void refreshFacebookAuthorization('auto');
  }, [config.accessToken, config.accessTokenExpiresAt]);

  useEffect(() => {
    return window.fbAdsAutomation.onFacebookServerOAuthResult((payload) => {
      void handleFacebookServerOAuthCallback(payload);
    });
  }, []);

  function resetFacebookAuthorizationSession() {
    setFacebookAuthStatus('disconnected');
    setServerOAuthAuthorizationUrl('');
    setServerOAuthState('');
    serverOAuthStateRef.current = '';
    setServerOAuthWaiting(false);
    autoRefreshAttemptedRef.current = false;
  }

  function applyFacebookStartupState(localConfig: LocalStartupConfig, facebookAppStatus: FacebookAppStatus) {
    setFacebookAppConfigured(facebookAppStatus.configured);
    setFacebookAppError(facebookAppStatus.error ?? '');

    if (isFacebookAuthorizationMode(localConfig.authorizationMode) && localConfig.accessToken) {
      setFacebookAuthStatus(resolveFacebookAuthStatus(
        localConfig.accessToken,
        localConfig.accessTokenExpiresAt ?? '',
        'disconnected'
      ));
    }

    if (!facebookAppStatus.configured && localConfig.authorizationMode === 'facebook-device') {
      setStatus(facebookAppStatus.error ?? '软件未配置 Meta App');
    } else if (localConfig.accessToken) {
      setStatus('已加载软件目录本地授权配置');
    } else if (localConfig.proxy) {
      setStatus('已加载本地代理配置');
    }
  }

  async function authorizeWithFacebook() {
    if (isCockpitLocked()) {
      return;
    }

    if (!facebookAppConfigured) {
      setStatus(facebookAppError || '软件未配置 Meta App');
      return;
    }

    clearBusinesses();
    clearPages();
    setBusy(true);
    setStatus('正在生成 Facebook Device Login 验证码...');
    try {
      const result = await window.fbAdsAutomation.facebookOAuth({
        apiVersion: config.apiVersion
      });
      setFacebookAuthStatus(result.status);

      const patch = buildFacebookAuthorizationPatch(result);
      if (patch) {
        const nextConfig = { ...config, ...patch, authorizationMode: 'facebook-device' as const };
        patchConfig({ ...patch, authorizationProfileId: result.authorizationProfileId ?? config.authorizationProfileId, authorizationMode: 'facebook-device' });
        setStatus('设备授权成功：已连接 Facebook 账号');
        appendExecutionLog('success', '设备授权成功，已获取长期 Access Token');
        return;
      }

      const message = result.error || '未知错误';
      setStatus(`设备授权失败：${message}`);
      appendExecutionLog('error', `设备授权失败：${message}`);
    } catch (error) {
      const message = readErrorMessage(error);
      setFacebookAuthStatus(message.includes('过期') ? 'expired' : 'disconnected');
      setStatus(`设备授权失败：${message}`);
      appendExecutionLog('error', `设备授权失败：${message}`);
    } finally {
      setBusy(false);
    }
  }

  async function authorizeWithFacebookServer() {
    if (isCockpitLocked()) {
      return;
    }

    const serverUrl = resolveFacebookOAuthWorkerUrl(config);
    if (!serverUrl) {
      setStatus('请先在 fb-ads.local.json 配置 facebookOAuthWorkerUrl');
      return;
    }

    clearBusinesses();
    clearPages();
    setBusy(true);
    setStatus('正在生成网页登录授权链接...');
    try {
      const result = await window.fbAdsAutomation.createFacebookServerOAuthLink({
        apiVersion: config.apiVersion,
        serverUrl
      });
      if (result.success && result.authorizationUrl && result.state) {
        if (result.authorizationProfileId) patchConfig({ authorizationProfileId: result.authorizationProfileId });
        setServerOAuthAuthorizationUrl(result.authorizationUrl);
        setServerOAuthState(result.state);
        setServerOAuthWaiting(true);
        setStatus('已生成网页登录授权链接：复制到已登录 Facebook 的浏览器打开，软件会自动等待回传');
        appendExecutionLog('info', '已生成网页登录授权链接，等待浏览器授权完成后自动回传');
        return;
      }

      const message = result.error || '未知错误';
      setStatus(`网页登录授权失败：${message}`);
      appendExecutionLog('error', `网页登录授权失败：${message}`);
    } catch (error) {
      const message = readErrorMessage(error);
      setFacebookAuthStatus(message.includes('过期') ? 'expired' : 'disconnected');
      setStatus(`网页登录授权失败：${message}`);
      appendExecutionLog('error', `网页登录授权失败：${message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleFacebookServerOAuthCallback(payload: { serverUrl: string; state: string; result: Parameters<typeof buildFacebookAuthorizationPatch>[0] }) {
    if (!payload.state || payload.state !== serverOAuthStateRef.current) {
      return;
    }

    setServerOAuthWaiting(false);
    const result = payload.result;
    setFacebookAuthStatus(result.status);

    const patch = buildFacebookAuthorizationPatch(result);
    if (patch) {
      const nextConfig = {
        ...configRef.current,
        ...patch,
        facebookOAuthWorkerUrl: payload.serverUrl,
        authorizationMode: 'facebook-server' as const
      };
      patchConfig({
        ...patch,
        facebookOAuthWorkerUrl: payload.serverUrl,
        authorizationMode: 'facebook-server'
      });
      setServerOAuthAuthorizationUrl('');
      setServerOAuthState('');
      setStatus('网页登录授权成功：已连接 Facebook 账号');
      appendExecutionLog('success', '网页登录授权成功，浏览器结果已自动回传');
      return;
    }

    const message = result.error || '未知错误';
    setStatus(`网页登录授权失败：${message}`);
    appendExecutionLog('error', `网页登录授权失败：${message}`);
  }

  async function copyServerOAuthAuthorizationUrl() {
    if (!serverOAuthAuthorizationUrl) {
      recordUserAction('复制网页登录授权链接', {
        result: 'skipped',
        reason: 'missing-authorization-url'
      });
      setStatus('请先生成网页登录授权链接');
      return;
    }

    try {
      await navigator.clipboard.writeText(serverOAuthAuthorizationUrl);
      recordUserAction('复制网页登录授权链接', {
        result: 'success',
        hasAuthorizationUrl: true
      });
      setStatus('已复制网页登录授权链接，请粘贴到浏览器打开');
      appendExecutionLog('info', '已复制网页登录授权链接');
    } catch (error) {
      const message = readErrorMessage(error);
      recordUserAction('复制网页登录授权链接', {
        result: 'failed',
        error: message
      });
      setStatus(`复制授权链接失败：${message}`);
      appendExecutionLog('warning', '复制授权链接失败，请手动选中链接复制');
    }
  }

  async function refreshFacebookAuthorization(trigger: 'manual' | 'auto' = 'manual') {
    if (isCockpitLocked()) {
      return;
    }

    if (!config.accessToken.trim()) {
      setFacebookAuthStatus('disconnected');
      setStatus(config.authorizationMode === 'facebook-server' ? '请先使用 网页登录授权' : '请先使用 设备授权');
      return;
    }

    if (config.authorizationMode === 'facebook-device' && !facebookAppConfigured) {
      setStatus(facebookAppError || '软件未配置 Meta App');
      return;
    }

    setBusy(true);
    setStatus(trigger === 'auto' ? '正在自动刷新 Facebook 授权...' : '正在刷新 Facebook 授权...');
    try {
      const result = config.authorizationMode === 'facebook-server'
        ? await window.fbAdsAutomation.refreshFacebookServerOAuth({
          apiVersion: config.apiVersion,
          accessToken: config.accessToken
        })
        : await window.fbAdsAutomation.refreshFacebookOAuth({
          apiVersion: config.apiVersion,
          accessToken: config.accessToken
        });
      setFacebookAuthStatus(result.status);

      const patch = buildFacebookAuthorizationPatch(result);
      if (patch) {
        const authorizationMode = config.authorizationMode === 'facebook-server'
          ? 'facebook-server' as const
          : 'facebook-device' as const;
        const nextConfig = { ...config, ...patch, authorizationMode };
        patchConfig({ ...patch, authorizationMode });
        setStatus(trigger === 'auto' ? 'Facebook 授权已自动刷新' : 'Facebook 授权已刷新');
        appendExecutionLog('success', trigger === 'auto' ? 'Facebook 授权已自动刷新' : 'Facebook 授权已刷新');
        return;
      }

      const message = result.error || '未知错误';
      setStatus(`授权刷新失败：${message}`);
      appendExecutionLog('warning', `Facebook 授权刷新失败：${message}`);
    } catch (error) {
      const message = readErrorMessage(error);
      setFacebookAuthStatus(message.includes('过期') ? 'expired' : facebookAuthStatus);
      setStatus(`授权刷新失败：${message}`);
      appendExecutionLog('warning', `Facebook 授权刷新失败：${message}`);
    } finally {
      setBusy(false);
    }
  }

  async function clearFacebookAuthorization() {
    if (isCockpitLocked()) {
      return;
    }

    setBusy(true);
    try {
      await window.fbAdsAutomation.clearFacebookAuthorization();
      patchConfig({
        ...clearFacebookAuthorizationPatch(),
        authorizationMode: config.authorizationMode === 'facebook-server' ? 'facebook-server' : 'facebook-device'
      });
      setFacebookAuthStatus('disconnected');
      setServerOAuthAuthorizationUrl('');
      setServerOAuthState('');
      setServerOAuthWaiting(false);
      clearAdAccounts();
      clearSourceObjects();
      clearBusinesses();
      clearPages();
      setStatus('已清除本机 Facebook 授权；如需撤销应用权限，请前往 Facebook 设置');
      appendExecutionLog('info', '已清除本机 Facebook 授权');
    } catch (error) {
      const message = readErrorMessage(error);
      setStatus(`清除授权失败：${message}`);
      appendExecutionLog('error', `清除授权失败：${message}`);
    } finally {
      setBusy(false);
    }
  }

  function selectAuthorizationMode(authorizationMode: AuthorizationMode) {
    if (isCockpitLocked()) {
      return;
    }

    recordUserAction('选择授权方式', {
      authorizationMode,
      authorizationModeLabel: formatAuthorizationModeLabel(authorizationMode)
    });
    patchConfig({ authorizationMode });
    clearAdAccounts();
    clearBusinesses();
    clearPages();
    if (authorizationMode === 'access-token') {
      setFacebookAuthStatus('disconnected');
    }
  }

  function patchAccessToken(accessToken: string) {
    if (isCockpitLocked()) {
      return;
    }

    setFacebookAuthStatus('disconnected');
    clearAdAccounts();
    clearBusinesses();
    clearPages();
    patchConfig({
      authorizationMode: 'access-token',
      accessToken,
      accessTokenExpiresAt: '',
      facebookUserId: '',
      facebookUserName: ''
    });
  }

  async function saveAccessTokenAuthorization() {
    if (isCockpitLocked()) {
      return;
    }

    const nextConfig = {
      ...config,
      authorizationMode: 'access-token' as const,
      accessToken: config.accessToken.trim(),
      accessTokenExpiresAt: '',
      facebookUserId: '',
      facebookUserName: ''
    };
    setBusy(true);
    try {
      const saved = await window.fbAdsAutomation.saveAuthorizationToken(nextConfig);
      patchConfig({ ...(saved.selected ?? clearFacebookAuthorizationPatch()), authorizationProfileId: saved.selectedId });
      setStatus(nextConfig.accessToken ? 'Access Token 已保存到软件目录配置' : '已清空 Access Token');
      appendExecutionLog('info', 'Access Token 已保存到软件目录配置');
    } catch (error) {
      const message = readErrorMessage(error);
      setStatus(`保存 Access Token 失败：${message}`);
      appendExecutionLog('error', `保存 Access Token 失败：${message}`);
    } finally {
      setBusy(false);
    }
  }

  function patchConfig(patch: Partial<AutomationConfig>) {
    if (isCockpitLocked()) {
      return;
    }

    setConfig((current) => ({ ...current, ...patch }));
    resetExecutionState();
  }

  return {
    resetFacebookAuthorizationSession,
    applyFacebookStartupState,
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
  };
}

export function resolveFacebookOAuthWorkerUrl(config: AutomationConfig): string {
  return config.facebookOAuthWorkerUrl.trim();
}

export function isFacebookAuthorizationMode(mode: AuthorizationMode | undefined): boolean {
  return mode === 'facebook-device' || mode === 'facebook-server';
}

export function formatAuthorizationModeLabel(authorizationMode: AuthorizationMode): string {
  if (authorizationMode === 'facebook-server') {
    return '网页登录授权';
  }
  if (authorizationMode === 'facebook-device') {
    return '设备授权';
  }
  return 'Access Token';
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : '未知错误';
}
