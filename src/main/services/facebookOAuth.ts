import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import type {
  FacebookOAuthRefreshRequest,
  FacebookOAuthRequest,
  FacebookOAuthResult,
  FacebookServerOAuthLinkResult,
  FacebookServerOAuthRefreshRequest,
  FacebookServerOAuthRequest
} from '../../shared/types.js';
import { formatRetryProgressLog } from '../../shared/retryLogs.js';
import type { FacebookAppCredentials } from './facebookAppCredentials.js';

export const FACEBOOK_OAUTH_REDIRECT_URI = 'https://www.facebook.com/connect/login_success.html';
export const FACEBOOK_OAUTH_REQUIRED_SCOPES = [
  'ads_management',
  'business_management',
  'pages_show_list',
  'pages_read_engagement'
];
const FACEBOOK_DEVICE_VERIFICATION_URI = 'https://www.facebook.com/device';
const DEFAULT_DEVICE_LOGIN_MAX_WAIT_SECONDS = 480;
const FACEBOOK_COOKIE_DIAGNOSTIC_NAMES = ['c_user', 'xs', 'fr', 'datr', 'sb'] as const;
const FACEBOOK_SERVER_OAUTH_LOOPBACK_HOST = '127.0.0.1';
const FACEBOOK_SERVER_OAUTH_LOOPBACK_PATH = '/facebook/oauth/complete';
const FACEBOOK_SERVER_OAUTH_LOOPBACK_TIMEOUT_MS = 10 * 60 * 1000;

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

interface BuildFacebookOAuthUrlOptions {
  apiVersion: string;
  appId: string;
  redirectUri: string;
  scopes: string[];
  state: string;
}

interface BuildFacebookServerOAuthStartUrlOptions {
  serverUrl: string;
  apiVersion: string;
  scopes: string[];
  state: string;
  desktopRedirectUri?: string;
}

interface ExchangeFacebookOAuthCodeOptions {
  apiVersion: string;
  appId: string;
  appSecret: string;
  code?: string;
  shortAccessToken?: string;
  redirectUri: string;
  requiredScopes: string[];
  fetch?: FetchLike;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: MetaOAuthError;
}

interface FacebookDeviceLoginResponse {
  code?: string;
  user_code?: string;
  verification_uri?: string;
  expires_in?: number;
  interval?: number;
  error?: MetaOAuthError;
}

interface PermissionResponse {
  data?: Array<{
    permission?: string;
    status?: string;
  }>;
  error?: MetaOAuthError;
}

interface FacebookUserResponse {
  id?: string;
  name?: string;
  error?: MetaOAuthError;
}

interface MetaOAuthError {
  message?: string;
  code?: number;
  error_subcode?: number;
  type?: string;
}

interface FacebookDeviceLoginSession {
  code: string;
  userCode: string;
  verificationUri: string;
  expiresInSeconds: number;
  intervalSeconds: number;
}

interface FacebookDeviceLoginCredentials {
  appId: string;
  clientToken: string;
}

interface FormPostRequest {
  url: string;
  init: RequestInit;
}

interface DeviceLoginWindow {
  loadURL(url: string): Promise<unknown>;
  close(): void;
  isDestroyed(): boolean;
  setMenuBarVisibility(visible: boolean): void;
  on(event: 'closed', listener: () => void): void;
}

interface OAuthWindow {
  loadURL(url: string): Promise<unknown>;
  close(): void;
  isDestroyed(): boolean;
  setMenuBarVisibility(visible: boolean): void;
  on(event: 'closed', listener: () => void): void;
  webContents: {
    getURL(): string;
    executeJavaScript?<T = unknown>(code: string, userGesture?: boolean): Promise<T>;
    on(
      event: 'will-redirect' | 'did-navigate' | 'will-navigate' | 'did-navigate-in-page' | 'did-finish-load',
      listener: (_event: unknown, url?: string) => void
    ): void;
    session?: {
      cookies?: {
        get(filter?: { url?: string; domain?: string }): Promise<FacebookSessionCookie[]>;
      };
    };
  };
}

interface FacebookSessionCookie {
  name?: string;
  value?: string;
  domain?: string;
}

interface AuthorizeFacebookOAuthOptions {
  createWindow?: () => OAuthWindow | Promise<OAuthWindow>;
  createDeviceLoginWindow?: (deviceLogin: FacebookDeviceLoginSession) => DeviceLoginWindow | Promise<DeviceLoginWindow>;
  fetch?: FetchLike;
  logger?: Pick<Console, 'info'>;
  state?: string;
  sleep?: (ms: number) => Promise<void>;
}

interface AuthorizeFacebookServerOAuthOptions {
  createWindow?: () => OAuthWindow | Promise<OAuthWindow>;
  fetch?: FetchLike;
  logger?: Pick<Console, 'info'>;
  state?: string;
  sleep?: (ms: number) => Promise<void>;
}

interface CreateFacebookServerOAuthManualLinkOptions {
  state?: string;
  desktopRedirectUri?: string;
}

interface RefreshFacebookServerOAuthOptions {
  fetch?: FetchLike;
}

export interface FacebookServerOAuthLoopbackSession {
  authorizationUrl: string;
  desktopRedirectUri: string;
  state: string;
  done: Promise<FacebookOAuthResult>;
  close(): void;
}

export type FacebookServerOAuthRedirectResult = FacebookOAuthResult & {
  authorizationCode?: string;
  redirectUri?: string;
};

export type FacebookOAuthRedirectResult =
  | { type: 'code'; code: string }
  | { type: 'token'; accessToken: string }
  | { type: 'error'; error: string }
  | { type: 'ignored' };

export function buildFacebookOAuthUrl(options: BuildFacebookOAuthUrlOptions): string {
  const url = new URL(`https://www.facebook.com/${normalizeApiVersion(options.apiVersion)}/dialog/oauth`);
  url.searchParams.set('client_id', options.appId);
  url.searchParams.set('redirect_uri', options.redirectUri);
  url.searchParams.set('scope', options.scopes.join(','));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('state', options.state);
  url.searchParams.set('auth_type', 'rerequest');
  return url.toString();
}

export function parseFacebookOAuthRedirect(
  url: string,
  redirectUri: string,
  expectedState: string
): FacebookOAuthRedirectResult {
  const parsedUrl = tryParseUrl(url);
  const expectedUrl = tryParseUrl(redirectUri);
  if (!parsedUrl || !expectedUrl || !isSameRedirectTarget(parsedUrl, expectedUrl)) {
    return { type: 'ignored' };
  }

  const hashParams = new URLSearchParams(parsedUrl.hash.startsWith('#') ? parsedUrl.hash.slice(1) : parsedUrl.hash);
  const state = parsedUrl.searchParams.get('state') || hashParams.get('state');
  if (state !== expectedState) {
    return { type: 'ignored' };
  }

  const error = parsedUrl.searchParams.get('error') || hashParams.get('error');
  if (error) {
    return {
      type: 'error',
      error: redactSensitiveOAuthText(
        parsedUrl.searchParams.get('error_description') || hashParams.get('error_description') || error
      )
    };
  }

  const code = parsedUrl.searchParams.get('code');
  if (code) {
    return { type: 'code', code };
  }

  const accessToken = hashParams.get('access_token');
  return accessToken ? { type: 'token', accessToken } : { type: 'ignored' };
}

export function buildFacebookServerOAuthStartUrl(options: BuildFacebookServerOAuthStartUrlOptions): string {
  const url = buildFacebookServerOAuthEndpointUrl(options.serverUrl, '/facebook/oauth/start');
  url.searchParams.set('api_version', normalizeApiVersion(options.apiVersion));
  url.searchParams.set('scope', options.scopes.join(','));
  url.searchParams.set('state', options.state);
  if (options.desktopRedirectUri) {
    url.searchParams.set('desktop_redirect_uri', options.desktopRedirectUri);
  }
  return url.toString();
}

export function parseFacebookServerOAuthRedirect(
  url: string,
  serverUrl: string,
  expectedState: string
): FacebookServerOAuthRedirectResult | null {
  const parsedUrl = tryParseUrl(url);
  const doneUrl = tryBuildFacebookServerOAuthEndpointUrl(serverUrl, '/facebook/oauth/done');
  if (!parsedUrl || !doneUrl || !isSameRedirectTarget(parsedUrl, doneUrl)) {
    return null;
  }

  const callbackUrl = tryBuildFacebookServerOAuthEndpointUrl(serverUrl, '/facebook/oauth/callback');
  return readFacebookServerOAuthResultFromParams(
    readUrlSearchAndHashParams(parsedUrl),
    expectedState,
    callbackUrl?.toString() || ''
  );
}

export function createFacebookServerOAuthManualLink(
  request: FacebookServerOAuthRequest,
  options: CreateFacebookServerOAuthManualLinkOptions = {}
): FacebookServerOAuthLinkResult {
  const serverUrl = request.serverUrl.trim();
  if (!serverUrl) {
    return { success: false, error: '请在 fb-ads.local.json 配置 facebookOAuthWorkerUrl' };
  }

  const state = options.state ?? randomUUID();
  try {
    const startOptions: BuildFacebookServerOAuthStartUrlOptions = {
      serverUrl,
      apiVersion: request.apiVersion,
      scopes: FACEBOOK_OAUTH_REQUIRED_SCOPES,
      state
    };
    if (options.desktopRedirectUri) {
      startOptions.desktopRedirectUri = options.desktopRedirectUri;
    }
    const result: FacebookServerOAuthLinkResult = {
      success: true,
      state,
      authorizationUrl: buildFacebookServerOAuthStartUrl(startOptions)
    };
    if (options.desktopRedirectUri) {
      result.desktopRedirectUri = options.desktopRedirectUri;
    }
    return result;
  } catch (error) {
    return { success: false, error: readErrorMessage(error) };
  }
}

export async function createFacebookServerOAuthLoopbackSession(
  request: FacebookServerOAuthRequest,
  credentials: FacebookAppCredentials,
  options: Pick<AuthorizeFacebookServerOAuthOptions, 'fetch' | 'state'> = {}
): Promise<FacebookServerOAuthLoopbackSession> {
  const state = options.state ?? randomUUID();
  const server = createServer();
  let settled = false;
  let tokenExchangeStarted = false;
  let timeout: NodeJS.Timeout | undefined;
  let resolveDone!: (result: FacebookOAuthResult) => void;
  const done = new Promise<FacebookOAuthResult>((resolve) => {
    resolveDone = resolve;
  });

  const finish = (result: FacebookOAuthResult) => {
    if (settled) {
      return;
    }

    settled = true;
    if (timeout) {
      clearTimeout(timeout);
    }
    server.close();
    resolveDone(result);
  };

  server.on('request', (incoming, response) => {
    void (async () => {
      const requestUrl = new URL(
        incoming.url || '/',
        `http://${incoming.headers.host || `${FACEBOOK_SERVER_OAUTH_LOOPBACK_HOST}:0`}`
      );
      if (incoming.method !== 'GET' || requestUrl.pathname !== FACEBOOK_SERVER_OAUTH_LOOPBACK_PATH) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Not found');
        return;
      }

      const callbackUrl = buildFacebookServerOAuthEndpointUrl(request.serverUrl, '/facebook/oauth/callback').toString();
      const result = readFacebookServerOAuthResultFromParams(requestUrl.searchParams, state, callbackUrl);
      if (!result) {
        response.writeHead(400, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store'
        });
        response.end('Invalid OAuth state');
        return;
      }
      if (result.authorizationCode && tokenExchangeStarted) {
        response.writeHead(409, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store'
        });
        response.end('Authorization code exchange already started');
        return;
      }
      tokenExchangeStarted = Boolean(result.authorizationCode);
      const finalResult = result?.authorizationCode
        ? await exchangeFacebookServerAuthorizationCode(request, credentials, result.authorizationCode, callbackUrl, options.fetch)
        : result;
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      response.end(buildFacebookServerOAuthLoopbackResultHtml(finalResult));
      finish(finalResult);
    })().catch((error: unknown) => {
      const result: FacebookOAuthResult = {
        success: false,
        status: isExpiredOrInvalidTokenError(error) ? 'expired' : 'disconnected',
        error: readErrorMessage(error)
      };
      if (!response.headersSent) {
        response.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store'
        });
      }
      response.end(buildFacebookServerOAuthLoopbackResultHtml(result));
      finish(result);
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, FACEBOOK_SERVER_OAUTH_LOOPBACK_HOST, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const address = server.address() as AddressInfo | null;
  if (!address?.port) {
    server.close();
    throw new Error('无法启动本机授权回调端口');
  }

  const desktopRedirectUri = `http://${FACEBOOK_SERVER_OAUTH_LOOPBACK_HOST}:${address.port}${FACEBOOK_SERVER_OAUTH_LOOPBACK_PATH}`;
  const link = createFacebookServerOAuthManualLink(request, { state, desktopRedirectUri });
  if (!link.success || !link.authorizationUrl) {
    server.close();
    throw new Error(link.error || '无法生成网页登录授权链接');
  }

  timeout = setTimeout(() => {
    finish({ success: false, status: 'disconnected', error: '等待浏览器授权回传超时，请重新生成授权链接' });
  }, FACEBOOK_SERVER_OAUTH_LOOPBACK_TIMEOUT_MS);

  return {
    authorizationUrl: link.authorizationUrl,
    desktopRedirectUri,
    state,
    done,
    close: () => {
      finish({ success: false, status: 'disconnected', error: '授权等待已取消' });
    }
  };
}

export async function authorizeFacebookServerOAuth(
  request: FacebookServerOAuthRequest,
  credentials: FacebookAppCredentials,
  options: AuthorizeFacebookServerOAuthOptions = {}
): Promise<FacebookOAuthResult> {
  const serverUrl = request.serverUrl.trim();
  if (!serverUrl) {
    return { success: false, status: 'disconnected', error: '请在 fb-ads.local.json 配置 facebookOAuthWorkerUrl' };
  }

  const state = options.state ?? randomUUID();
  const sleep = options.sleep ?? defaultSleep;
  let authUrl: string;
  try {
    const startOptions: BuildFacebookServerOAuthStartUrlOptions = {
      serverUrl,
      apiVersion: request.apiVersion,
      scopes: FACEBOOK_OAUTH_REQUIRED_SCOPES,
      state
    };
    authUrl = buildFacebookServerOAuthStartUrl(startOptions);
  } catch (error) {
    return { success: false, status: 'disconnected', error: readErrorMessage(error) };
  }

  const authWindow = await (options.createWindow?.() ?? createElectronOAuthWindow());
  return new Promise((resolve) => {
    let settled = false;
    let tokenExchangeStarted = false;
    let facebookHomeRetryCount = 0;
    let facebookHomeRetryScheduled = false;
    const maxFacebookHomeRetries = 2;
    const facebookHomeRetryDelayMs = 5000;
    const closeAuthWindow = () => {
      if (!authWindow.isDestroyed()) {
        authWindow.close();
      }
    };
    const settle = (result: FacebookOAuthResult) => {
      if (settled) {
        return;
      }

      settled = true;
      closeAuthWindow();
      resolve(result);
    };
    const loadAuthUrl = () => {
      options.logger?.info('Facebook Cloudflare Worker OAuth 打开授权 URL', {
        url: describeUrlForLog(authUrl)
      });
      void authWindow.loadURL(authUrl).catch((error: unknown) => {
        if (isAbortedNavigationError(error)) {
          return;
        }
        settle({ success: false, status: 'disconnected', error: readErrorMessage(error) });
      });
    };
    const canRetryAfterFacebookHomeEvent = (event: string) =>
      event === 'did-navigate' || event === 'did-navigate-in-page' || event === 'did-finish-load';
    const logFacebookCookieDiagnostics = (page: 'facebook-home' | 'facebook-login', event: string, currentUrl: string) => {
      void readFacebookCookieDiagnostics(authWindow)
        .then((diagnostics) => {
          options.logger?.info('Facebook Cloudflare Worker OAuth Cookie 诊断', {
            page,
            event,
            currentUrl: describeUrlForLog(currentUrl),
            ...diagnostics
          });
        })
        .catch((error: unknown) => {
          options.logger?.info('Facebook Cloudflare Worker OAuth Cookie 诊断失败', {
            page,
            event,
            currentUrl: describeUrlForLog(currentUrl),
            error: readErrorMessage(error)
          });
        });
    };
    const scheduleFacebookHomeRetry = (currentUrl: string) => {
      if (facebookHomeRetryScheduled || facebookHomeRetryCount >= maxFacebookHomeRetries) {
        return;
      }

      facebookHomeRetryScheduled = true;
      facebookHomeRetryCount += 1;
      options.logger?.info(formatRetryProgressLog(
        'Facebook Cloudflare Worker OAuth 弹窗进入首页，等待登录态后重新打开授权对话框',
        {
          attempt: facebookHomeRetryCount,
          maxAttempts: maxFacebookHomeRetries,
          waitMs: facebookHomeRetryDelayMs
        }
      ), {
        currentUrl: describeUrlForLog(currentUrl),
        retry: facebookHomeRetryCount,
        delayMs: facebookHomeRetryDelayMs
      });
      void sleep(facebookHomeRetryDelayMs)
        .then(() => {
          facebookHomeRetryScheduled = false;
          if (!settled) {
            loadAuthUrl();
          }
        })
        .catch((error: unknown) => {
          facebookHomeRetryScheduled = false;
          if (!settled) {
            settle({ success: false, status: 'disconnected', error: readErrorMessage(error) });
          }
        });
    };
    const handleUrl = async (event: string, nextUrl: string) => {
      options.logger?.info('Facebook Cloudflare Worker OAuth 导航 URL', {
        event,
        url: describeUrlForLog(nextUrl)
      });
      const result = parseFacebookServerOAuthRedirect(nextUrl, serverUrl, state);
      if (!result) {
        if (canRetryAfterFacebookHomeEvent(event)) {
          if (isFacebookHomeUrl(nextUrl)) {
            logFacebookCookieDiagnostics('facebook-home', event, nextUrl);
          } else if (isFacebookLoginUrl(nextUrl)) {
            logFacebookCookieDiagnostics('facebook-login', event, nextUrl);
          }
        }
        if (
          !settled &&
          isFacebookHomeUrl(nextUrl) &&
          facebookHomeRetryCount < maxFacebookHomeRetries
        ) {
          if (canRetryAfterFacebookHomeEvent(event)) {
            scheduleFacebookHomeRetry(nextUrl);
          }
        }
        return;
      }

      if (result.authorizationCode) {
        if (tokenExchangeStarted) {
          return;
        }
        tokenExchangeStarted = true;
        const callbackUrl = buildFacebookServerOAuthEndpointUrl(serverUrl, '/facebook/oauth/callback').toString();
        try {
          settle(await exchangeFacebookServerAuthorizationCode(
            request,
            credentials,
            result.authorizationCode,
            callbackUrl,
            options.fetch
          ));
        } catch (error) {
          settle({
            success: false,
            status: isExpiredOrInvalidTokenError(error) ? 'expired' : 'disconnected',
            error: readErrorMessage(error)
          });
        }
        return;
      }
      settle(result);
    };

    authWindow.webContents.on('will-redirect', (_event, url) => {
      if (url) {
        void handleUrl('will-redirect', url);
      }
    });
    authWindow.webContents.on('will-navigate', (_event, url) => {
      if (url) {
        void handleUrl('will-navigate', url);
      }
    });
    authWindow.webContents.on('did-navigate', (_event, url) => {
      if (url) {
        void handleUrl('did-navigate', url);
      }
    });
    authWindow.webContents.on('did-navigate-in-page', (_event, url) => {
      if (url) {
        void handleUrl('did-navigate-in-page', url);
      }
    });
    authWindow.webContents.on('did-finish-load', () => {
      void handleUrl('did-finish-load', authWindow.webContents.getURL());
    });
    authWindow.on('closed', () => {
      settle({ success: false, status: 'disconnected', error: '授权窗口已关闭' });
    });

    loadAuthUrl();
  });
}

export async function authorizeFacebookOAuth(
  request: FacebookOAuthRequest,
  credentials: FacebookAppCredentials,
  options: AuthorizeFacebookOAuthOptions = {}
): Promise<FacebookOAuthResult> {
  const appId = credentials.appId.trim();
  const appSecret = credentials.appSecret.trim();
  const clientToken = credentials.clientToken?.trim() ?? '';
  if (!appId || !appSecret) {
    return { success: false, status: 'disconnected', error: '请填写 App ID 和 App Secret' };
  }
  if (!/^\d+$/.test(appId)) {
    return { success: false, status: 'disconnected', error: 'App ID 只能包含数字' };
  }
  if (!clientToken) {
    return {
      success: false,
      status: 'disconnected',
      error: '请在 fb-ads.local.json 的 metaApp.clientToken 填写 Client Token（Meta 后台 Settings > Advanced > Client Token）'
    };
  }

  const fetchImpl = options.fetch ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  try {
    const deviceLogin = await requestFacebookDeviceLogin({
      apiVersion: request.apiVersion,
      credentials: { appId, clientToken },
      scopes: FACEBOOK_OAUTH_REQUIRED_SCOPES,
      fetch: fetchImpl
    });
    const deviceWindow = await (
      options.createDeviceLoginWindow?.(deviceLogin) ?? createElectronDeviceLoginWindow()
    );

    return await new Promise((resolve) => {
      let settled = false;
      const closeDeviceWindow = () => {
        if (!deviceWindow.isDestroyed()) {
          deviceWindow.close();
        }
      };
      const settle = (result: FacebookOAuthResult) => {
        if (settled) {
          return;
        }

        settled = true;
        closeDeviceWindow();
        resolve(result);
      };

      deviceWindow.on('closed', () => {
        if (!settled) {
          settle({ success: false, status: 'disconnected', error: '授权窗口已关闭' });
        }
      });

      void deviceWindow.loadURL(buildFacebookDeviceLoginInstructionUrl(deviceLogin)).then(() => {
        options.logger?.info('Facebook Device Login 已显示验证码', {
          verificationUri: deviceLogin.verificationUri,
          expiresInSeconds: deviceLogin.expiresInSeconds
        });
        return pollFacebookDeviceLoginStatus({
          apiVersion: request.apiVersion,
          credentials: { appId, clientToken },
          code: deviceLogin.code,
          expiresInSeconds: deviceLogin.expiresInSeconds,
          intervalSeconds: deviceLogin.intervalSeconds,
          fetch: fetchImpl,
          sleep,
          isCancelled: () => settled
        });
      }).then((shortAccessToken) => exchangeFacebookOAuthCode({
        apiVersion: request.apiVersion,
        appId,
        appSecret,
        shortAccessToken,
        redirectUri: FACEBOOK_OAUTH_REDIRECT_URI,
        requiredScopes: FACEBOOK_OAUTH_REQUIRED_SCOPES,
        fetch: fetchImpl
      })).then(settle, (error: unknown) => {
        settle({
          success: false,
          status: isExpiredOrInvalidTokenError(error) ? 'expired' : 'disconnected',
          error: readErrorMessage(error)
        });
      });
    });
  } catch (error) {
    return {
      success: false,
      status: isExpiredOrInvalidTokenError(error) ? 'expired' : 'disconnected',
      error: readErrorMessage(error)
    };
  }
}

async function requestFacebookDeviceLogin(options: {
  apiVersion: string;
  credentials: FacebookDeviceLoginCredentials;
  scopes: string[];
  fetch: FetchLike;
}): Promise<FacebookDeviceLoginSession> {
  const response = await fetchJsonRequest<FacebookDeviceLoginResponse>(
    buildDeviceLoginRequest(options.apiVersion, options.credentials, options.scopes),
    options.fetch
  );
  if (!response.code || !response.user_code) {
    throw new Error('Meta 未返回 device code 或 user code');
  }

  return {
    code: response.code,
    userCode: response.user_code,
    verificationUri: response.verification_uri || FACEBOOK_DEVICE_VERIFICATION_URI,
    expiresInSeconds: readPositiveNumber(response.expires_in, DEFAULT_DEVICE_LOGIN_MAX_WAIT_SECONDS),
    intervalSeconds: readPositiveNumber(response.interval, 5)
  };
}

async function pollFacebookDeviceLoginStatus(options: {
  apiVersion: string;
  credentials: FacebookDeviceLoginCredentials;
  code: string;
  expiresInSeconds: number;
  intervalSeconds: number;
  fetch: FetchLike;
  sleep: (ms: number) => Promise<void>;
  isCancelled: () => boolean;
}): Promise<string> {
  const deadline = Date.now() + Math.min(options.expiresInSeconds, DEFAULT_DEVICE_LOGIN_MAX_WAIT_SECONDS) * 1000;
  let intervalMs = Math.max(options.intervalSeconds, 1) * 1000;

  while (Date.now() < deadline) {
    await options.sleep(intervalMs);
    if (options.isCancelled()) {
      throw new Error('授权窗口已关闭');
    }

    try {
      const response = await fetchJsonRequest<TokenResponse>(
        buildDeviceLoginStatusRequest(options.apiVersion, options.credentials, options.code),
        options.fetch
      );
      return requireAccessToken(response, 'Meta 未返回短期 Access Token');
    } catch (error) {
      const message = readErrorMessage(error);
      if (isSlowDownDeviceLoginError(message)) {
        intervalMs += 5000;
        continue;
      }
      if (isPendingDeviceLoginError(message)) {
        continue;
      }
      throw error;
    }
  }

  throw new Error('等待 Facebook Device Login 授权超时');
}

function buildDeviceLoginRequest(
  apiVersion: string,
  credentials: FacebookDeviceLoginCredentials,
  scopes: string[]
): FormPostRequest {
  return buildPostFormRequest(apiVersion, '/device/login', {
    access_token: createClientAccessToken(credentials),
    scope: scopes.join(',')
  });
}

function buildDeviceLoginStatusRequest(
  apiVersion: string,
  credentials: FacebookDeviceLoginCredentials,
  code: string
): FormPostRequest {
  return buildPostFormRequest(apiVersion, '/device/login_status', {
    access_token: createClientAccessToken(credentials),
    code
  });
}

function buildPostFormRequest(apiVersion: string, path: string, params: Record<string, string>): FormPostRequest {
  return {
    url: `https://graph.facebook.com/${normalizeApiVersion(apiVersion)}${path}`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString()
    }
  };
}

function createClientAccessToken(credentials: FacebookDeviceLoginCredentials): string {
  return `${credentials.appId}|${credentials.clientToken}`;
}

function buildFacebookDeviceLoginInstructionUrl(deviceLogin: FacebookDeviceLoginSession): string {
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Facebook Device Login 授权</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #f5f7fb;
      color: #172033;
      font-family: "Segoe UI", "Microsoft YaHei", Arial, sans-serif;
    }
    main {
      width: min(520px, calc(100vw - 40px));
      padding: 32px;
      border-radius: 18px;
      background: #fff;
      box-shadow: 0 18px 60px rgba(23, 32, 51, 0.14);
    }
    h1 {
      margin: 0 0 16px;
      font-size: 22px;
    }
    p {
      margin: 10px 0;
      line-height: 1.7;
    }
    .code {
      margin: 22px 0;
      padding: 20px;
      border-radius: 14px;
      background: #eef4ff;
      color: #0b57d0;
      font-size: 34px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-align: center;
    }
    a {
      color: #0b57d0;
      font-weight: 700;
    }
    .hint {
      color: #5d6b82;
      font-size: 14px;
    }
  </style>
</head>
<body>
  <main>
    <h1>Facebook 授权</h1>
    <p>请让需要授权广告账户的用户打开下面的网址，并输入验证码。</p>
    <p><a href="${escapeHtml(deviceLogin.verificationUri)}">${escapeHtml(deviceLogin.verificationUri)}</a></p>
    <div class="code">${escapeHtml(deviceLogin.userCode)}</div>
    <p class="hint">授权完成后软件会自动继续，并保存长期 Access Token。请不要把验证码发给无关人员。</p>
  </main>
</body>
</html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

export async function refreshFacebookOAuth(
  request: FacebookOAuthRefreshRequest,
  credentials: FacebookAppCredentials,
  options: Pick<AuthorizeFacebookOAuthOptions, 'fetch'> = {}
): Promise<FacebookOAuthResult> {
  const exchangeOptions: ExchangeFacebookOAuthCodeOptions = {
    apiVersion: request.apiVersion,
    appId: credentials.appId,
    appSecret: credentials.appSecret,
    shortAccessToken: request.accessToken,
    redirectUri: FACEBOOK_OAUTH_REDIRECT_URI,
    requiredScopes: FACEBOOK_OAUTH_REQUIRED_SCOPES
  };
  if (options.fetch) {
    exchangeOptions.fetch = options.fetch;
  }
  try {
    return await exchangeFacebookOAuthCode(exchangeOptions);
  } catch (error) {
    return {
      success: false,
      status: isExpiredOrInvalidTokenError(error) ? 'expired' : 'disconnected',
      error: readErrorMessage(error)
    };
  }
}

export async function refreshFacebookServerOAuth(
  request: FacebookServerOAuthRefreshRequest,
  credentials: FacebookAppCredentials,
  options: RefreshFacebookServerOAuthOptions = {}
): Promise<FacebookOAuthResult> {
  if (!request.accessToken.trim()) {
    return { success: false, status: 'disconnected', error: '请先完成 网页登录授权' };
  }
  return refreshFacebookOAuth(
    { apiVersion: request.apiVersion, accessToken: request.accessToken },
    credentials,
    options
  );
}

async function exchangeFacebookServerAuthorizationCode(
  request: FacebookServerOAuthRequest,
  credentials: FacebookAppCredentials,
  authorizationCode: string,
  redirectUri: string,
  fetchImpl?: FetchLike
): Promise<FacebookOAuthResult> {
  const exchangeOptions: ExchangeFacebookOAuthCodeOptions = {
    apiVersion: request.apiVersion,
    appId: credentials.appId,
    appSecret: credentials.appSecret,
    code: authorizationCode,
    redirectUri,
    requiredScopes: FACEBOOK_OAUTH_REQUIRED_SCOPES
  };
  if (fetchImpl) {
    exchangeOptions.fetch = fetchImpl;
  }
  return exchangeFacebookOAuthCode(exchangeOptions);
}

export async function exchangeFacebookOAuthCode(
  options: ExchangeFacebookOAuthCodeOptions
): Promise<FacebookOAuthResult> {
  const fetchImpl = options.fetch ?? fetch;
  const shortAccessToken = options.shortAccessToken ?? await exchangeCodeForShortToken(options, fetchImpl);
  const longToken = await fetchJson<TokenResponse>(
    buildTokenExchangeUrl(options.apiVersion, {
      grant_type: 'fb_exchange_token',
      client_id: options.appId,
      client_secret: options.appSecret,
      fb_exchange_token: shortAccessToken
    }),
    fetchImpl
  );
  const longAccessToken = requireAccessToken(longToken, 'Facebook 授权未返回长期 Access Token');
  const permissions = await fetchJson<PermissionResponse>(
    buildGraphUrl(options.apiVersion, '/me/permissions', { access_token: longAccessToken }),
    fetchImpl
  );
  const grantedScopes = readGrantedScopes(permissions);
  const user = await fetchJson<FacebookUserResponse>(
    buildGraphUrl(options.apiVersion, '/me', {
      fields: 'id,name',
      access_token: longAccessToken
    }),
    fetchImpl
  );
  const missingScopes = options.requiredScopes.filter((scope) => !grantedScopes.includes(scope));
  if (missingScopes.length > 0) {
    return {
      success: false,
      status: 'permission-missing',
      facebookUserId: user.id ?? '',
      facebookUserName: user.name ?? '',
      grantedScopes,
      missingScopes,
      error: `授权权限不足：缺少 ${missingScopes.join('、')}`
    };
  }

  const result: FacebookOAuthResult = {
    success: true,
    status: 'connected',
    accessToken: longAccessToken,
    facebookUserId: user.id ?? '',
    facebookUserName: user.name ?? '',
    grantedScopes,
    missingScopes: []
  };
  const expiresAt = readExpiresAt(longToken.expires_in);
  if (expiresAt) {
    result.expiresAt = expiresAt;
  }
  return result;
}

async function exchangeCodeForShortToken(
  options: ExchangeFacebookOAuthCodeOptions,
  fetchImpl: FetchLike
): Promise<string> {
  if (!options.code) {
    throw new Error('Facebook 授权未返回 code 或短期 Access Token');
  }

  const shortToken = await fetchJson<TokenResponse>(
    buildTokenExchangeUrl(options.apiVersion, {
      client_id: options.appId,
      redirect_uri: options.redirectUri,
      client_secret: options.appSecret,
      code: options.code
    }),
    fetchImpl
  );
  return requireAccessToken(shortToken, 'Facebook 授权未返回短期 Access Token');
}

function buildTokenExchangeUrl(apiVersion: string, params: Record<string, string>): string {
  return buildGraphUrl(apiVersion, '/oauth/access_token', params);
}

function buildGraphUrl(apiVersion: string, path: string, params: Record<string, string>): string {
  const url = new URL(`https://graph.facebook.com/${normalizeApiVersion(apiVersion)}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

function buildFacebookServerOAuthEndpointUrl(serverUrl: string, endpointPath: string): URL {
  const url = new URL(serverUrl.trim());
  if (url.protocol !== 'https:') {
    throw new Error('facebookOAuthWorkerUrl 必须是 HTTPS');
  }
  const basePath = url.pathname.replace(/\/$/, '');
  url.pathname = `${basePath}${endpointPath}`;
  url.search = '';
  url.hash = '';
  return url;
}

function tryBuildFacebookServerOAuthEndpointUrl(serverUrl: string, endpointPath: string): URL | null {
  try {
    return buildFacebookServerOAuthEndpointUrl(serverUrl, endpointPath);
  } catch {
    return null;
  }
}

function readUrlSearchAndHashParams(url: URL): URLSearchParams {
  const params = new URLSearchParams(url.search);
  const hashParams = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.hash);
  for (const [key, value] of hashParams.entries()) {
    params.set(key, value);
  }
  return params;
}

function readFacebookServerOAuthResultFromParams(
  params: URLSearchParams,
  expectedState: string,
  fallbackRedirectUri: string
): FacebookServerOAuthRedirectResult | null {
  if (params.get('state') !== expectedState) {
    return null;
  }

  const error = params.get('error') || params.get('error_description');
  if (error) {
    return {
      success: false,
      status: 'disconnected',
      error: redactSensitiveOAuthText(error)
    };
  }

  const authorizationCode = params.get('code') ?? '';
  if (authorizationCode) {
    return {
      success: false,
      status: 'disconnected',
      authorizationCode,
      redirectUri: fallbackRedirectUri
    };
  }

  return {
    success: false,
    status: 'disconnected',
    error: '授权中转未返回 authorization code'
  };
}

function buildFacebookServerOAuthLoopbackResultHtml(result: FacebookOAuthResult): string {
  const title = result.success ? 'Facebook Authorization Complete' : 'Facebook Authorization Not Complete';
  const message = result.success
    ? 'The authorization result has been returned to the desktop application. You can return to the application and continue.'
    : `The authorization result could not be returned successfully: ${result.error || 'Unknown error'}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body {
      margin: 0;
      background: #f5f7fb;
      color: #172033;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
    }
    main {
      max-width: 560px;
      margin: 12vh auto 0;
      padding: 28px;
      background: #fff;
      border: 1px solid #d9e2ec;
      border-radius: 8px;
      box-shadow: 0 18px 50px rgba(23, 32, 51, 0.12);
    }
    h1 {
      margin: 0 0 12px;
      font-size: 22px;
    }
    p {
      margin: 0;
      line-height: 1.7;
    }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
  </main>
</body>
</html>`;
}

async function fetchJson<T extends { error?: MetaOAuthError }>(url: string, fetchImpl: FetchLike): Promise<T> {
  const response = await fetchImpl(url);
  const body = (await response.json().catch(() => ({}))) as T;
  if (!response.ok || body.error) {
    throw new Error(formatMetaOAuthError(body.error, response.status));
  }
  return body;
}

async function fetchJsonRequest<T extends { error?: MetaOAuthError }>(
  request: FormPostRequest,
  fetchImpl: FetchLike
): Promise<T> {
  const response = await fetchImpl(request.url, request.init);
  const body = (await response.json().catch(() => ({}))) as T;
  if (!response.ok || body.error) {
    throw new Error(formatMetaOAuthError(body.error, response.status));
  }
  return body;
}

function requireAccessToken(response: TokenResponse, fallback: string): string {
  if (!response.access_token) {
    throw new Error(fallback);
  }
  return response.access_token;
}

function readGrantedScopes(response: PermissionResponse): string[] {
  return (response.data ?? [])
    .filter((permission) => permission.status === 'granted' && permission.permission)
    .map((permission) => permission.permission as string);
}

function readExpiresAt(expiresIn: number | undefined): string | undefined {
  return expiresIn ? new Date(Date.now() + expiresIn * 1000).toISOString() : undefined;
}

function readPositiveNumber(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function normalizeApiVersion(apiVersion: string): string {
  const trimmed = apiVersion.trim();
  if (!trimmed) {
    return 'v25.0';
  }
  return trimmed.startsWith('v') ? trimmed : `v${trimmed}`;
}

function tryParseUrl(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function isSameRedirectTarget(actual: URL, expected: URL): boolean {
  return actual.origin === expected.origin && actual.pathname === expected.pathname;
}

function isFacebookHomeUrl(url: string): boolean {
  const parsedUrl = tryParseUrl(url);
  if (!parsedUrl || !isFacebookHost(parsedUrl.hostname)) {
    return false;
  }
  return parsedUrl.pathname === '/' || parsedUrl.pathname === '/home.php';
}

function isFacebookLoginUrl(url: string): boolean {
  const parsedUrl = tryParseUrl(url);
  if (!parsedUrl || !isFacebookHost(parsedUrl.hostname)) {
    return false;
  }
  return parsedUrl.pathname === '/login.php';
}

async function readFacebookCookieDiagnostics(authWindow: OAuthWindow) {
  const cookies = await (
    authWindow.webContents.session?.cookies?.get({ url: 'https://www.facebook.com' }) ??
    Promise.resolve([])
  );
  const names = Array.from(new Set(cookies
    .map((cookie) => cookie.name)
    .filter((name): name is string => Boolean(name))
  )).sort();
  const selectedValues = Object.fromEntries(cookies
    .filter((cookie) => isFacebookCookieDiagnosticName(cookie.name))
    .sort((left, right) => String(left.name).localeCompare(String(right.name)))
    .map((cookie) => [cookie.name as string, cookie.value ?? ''])
  );
  return {
    cookieCount: cookies.length,
    hasCUser: names.includes('c_user'),
    hasXs: names.includes('xs'),
    hasFr: names.includes('fr'),
    hasDatr: names.includes('datr'),
    names,
    selectedValues
  };
}

function isFacebookCookieDiagnosticName(name: string | undefined): name is typeof FACEBOOK_COOKIE_DIAGNOSTIC_NAMES[number] {
  return Boolean(name) && FACEBOOK_COOKIE_DIAGNOSTIC_NAMES.includes(name as typeof FACEBOOK_COOKIE_DIAGNOSTIC_NAMES[number]);
}

function isFacebookHost(hostname: string): boolean {
  return hostname === 'facebook.com' || hostname.endsWith('.facebook.com');
}

function describeUrlForLog(url: string): string {
  const parsedUrl = tryParseUrl(url);
  return parsedUrl
    ? `${formatSafeOrigin(parsedUrl)}${parsedUrl.pathname}${formatSafeSearch(parsedUrl.searchParams)}${formatSafeHash(parsedUrl.hash)}`
    : '无法解析的 URL';
}

function formatSafeOrigin(url: URL): string {
  if (isFacebookHost(url.hostname) || url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
    return url.origin;
  }
  return '<external-url>';
}

function formatSafeSearch(params: URLSearchParams): string {
  const value = formatSafeParams(params);
  return value ? `?${value}` : '';
}

function formatSafeHash(hash: string): string {
  if (!hash) {
    return '';
  }

  const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!rawHash.includes('=')) {
    return '#<redacted>';
  }

  const value = formatSafeParams(new URLSearchParams(rawHash));
  return value ? `#${value}` : '';
}

function formatSafeParams(params: URLSearchParams): string {
  return Array.from(params.entries())
    .map(([key, value]) => `${key}=${isSensitiveOAuthUrlParam(key) ? '<redacted>' : redactSensitiveOAuthText(value)}`)
    .join('&');
}

function isSensitiveOAuthUrlParam(key: string): boolean {
  return /^(?:access_token|app_secret|appsecret_proof|cancel_url|client_secret|code|desktop_redirect_uri|fb_exchange_token|next|redirect_uri|signed_request|token)$/i.test(key);
}

function formatMetaOAuthError(error: MetaOAuthError | undefined, status: number): string {
  const parts = [
    redactSensitiveOAuthText(error?.message || `Facebook OAuth 请求失败（HTTP ${status}）`),
    error?.code ? `code ${error.code}` : '',
    error?.error_subcode ? `subcode ${error.error_subcode}` : ''
  ].filter(Boolean);
  return parts.join('；');
}

function isExpiredOrInvalidTokenError(error: unknown): boolean {
  return /expired|invalid|invalidated|revoked|code 190|subcode (?:460|463|467)|过期/i.test(readErrorMessage(error));
}

function isAbortedNavigationError(error: unknown): boolean {
  return /ERR_ABORTED|aborted|\(-3\)\s+loading/i.test(readErrorMessage(error));
}

function isPendingDeviceLoginError(message: string): boolean {
  return /pending|not authorized|not been authorized|authorization.*wait|authorization/i.test(message);
}

function isSlowDownDeviceLoginError(message: string): boolean {
  return /slow_down|slow down|too many/i.test(message);
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? redactSensitiveOAuthText(error.message) : '未知错误';
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function redactSensitiveOAuthText(text: string): string {
  return text.replace(
    /\b(access_token|app_secret|appsecret_proof|client_secret|code|fb_exchange_token|signed_request|token)=([^&\s;]+)/gi,
    '$1=<redacted>'
  );
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function createElectronDeviceLoginWindow(): Promise<DeviceLoginWindow> {
  const { BrowserWindow } = await import('electron');
  const partition = `facebook-device-login-${randomUUID()}`;
  const authWindow = new BrowserWindow({
    width: 560,
    height: 520,
    show: true,
    title: 'Facebook Device Login 授权',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      partition
    }
  }) as DeviceLoginWindow;
  authWindow.setMenuBarVisibility(false);
  return authWindow;
}

async function createElectronOAuthWindow(): Promise<OAuthWindow> {
  const { BrowserWindow } = await import('electron');
  const partition = 'persist:facebook-oauth';
  const authWindow = new BrowserWindow({
    width: 600,
    height: 700,
    show: true,
    title: 'Facebook 登录授权',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      partition
    }
  }) as OAuthWindow;
  authWindow.setMenuBarVisibility(false);
  return authWindow;
}
