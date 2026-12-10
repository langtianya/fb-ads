import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FacebookOAuthRequest } from '../../shared/types.js';
import {
  authorizeFacebookServerOAuth,
  authorizeFacebookOAuth,
  buildFacebookServerOAuthStartUrl,
  buildFacebookOAuthUrl,
  createFacebookServerOAuthLoopbackSession,
  exchangeFacebookOAuthCode,
  FACEBOOK_OAUTH_REQUIRED_SCOPES,
  FACEBOOK_OAUTH_REDIRECT_URI,
  parseFacebookServerOAuthRedirect,
  parseFacebookOAuthRedirect,
  refreshFacebookServerOAuth,
  refreshFacebookOAuth
} from './facebookOAuth.js';

const TEST_APP_CREDENTIALS = { appId: '123456', appSecret: 'app-secret' };

describe('facebookOAuth', () => {
  it('requests every required ads, Business, and Page permission in each desktop OAuth flow', () => {
    expect(FACEBOOK_OAUTH_REQUIRED_SCOPES).toEqual([
      'ads_management',
      'business_management',
      'pages_show_list',
      'pages_read_engagement'
    ]);
  });

  it('hides the default menu bar in the Facebook login window', () => {
    const source = readFileSync(new URL('./facebookOAuth.ts', import.meta.url), 'utf8');

    expect(source).toContain('autoHideMenuBar: true');
    expect(source).toContain('authWindow.setMenuBarVisibility(false)');
  });

  it('uses a persistent Facebook login session for the authorization window', () => {
    const source = readFileSync(new URL('./facebookOAuth.ts', import.meta.url), 'utf8');

    expect(source).toContain("const partition = 'persist:facebook-oauth'");
    expect(source).toContain('partition');
    expect(source).not.toContain('const partition = `facebook-oauth-${randomUUID()}`');
    expect(source).not.toContain('clearStorageData');
  });

  it('builds a code-flow authorization url with state and every required permission', () => {
    const url = new URL(buildFacebookOAuthUrl({
      apiVersion: 'v25.0',
      appId: '123456',
      redirectUri: FACEBOOK_OAUTH_REDIRECT_URI,
      scopes: FACEBOOK_OAUTH_REQUIRED_SCOPES,
      state: 'state-1'
    }));

    expect(url.origin).toBe('https://www.facebook.com');
    expect(url.pathname).toBe('/v25.0/dialog/oauth');
    expect(url.searchParams.get('client_id')).toBe('123456');
    expect(url.searchParams.get('redirect_uri')).toBe('https://www.facebook.com/connect/login_success.html');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('scope')).toBe('ads_management,business_management,pages_show_list,pages_read_engagement');
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('auth_type')).toBe('rerequest');
  });

  it('accepts only the expected redirect uri and state when reading the OAuth code', () => {
    const redirectUri = FACEBOOK_OAUTH_REDIRECT_URI;
    const valid = `${redirectUri}?code=auth-code&state=expected-state`;

    expect(parseFacebookOAuthRedirect(valid, redirectUri, 'expected-state')).toEqual({
      type: 'code',
      code: 'auth-code'
    });
    expect(parseFacebookOAuthRedirect(`${redirectUri}?code=auth-code&state=wrong-state`, redirectUri, 'expected-state')).toEqual({
      type: 'ignored'
    });
    expect(parseFacebookOAuthRedirect('https://example.com/callback?code=auth-code&state=expected-state', redirectUri, 'expected-state')).toEqual({
      type: 'ignored'
    });
  });

  it('reads access tokens from Facebook login success hash redirects', () => {
    const redirectUri = FACEBOOK_OAUTH_REDIRECT_URI;
    const valid = `${redirectUri}#access_token=short-token&state=expected-state&expires_in=3600`;

    expect(parseFacebookOAuthRedirect(valid, redirectUri, 'expected-state')).toEqual({
      type: 'token',
      accessToken: 'short-token'
    });
  });

  it('exchanges an OAuth code for a long-lived token and verifies required permissions', async () => {
    const requestedUrls: string[] = [];
    const fetchImpl = async (input: string | URL | Request): Promise<Response> => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('/oauth/access_token') && url.includes('code=auth-code')) {
        return jsonResponse({ access_token: 'short-token', expires_in: 3600 });
      }
      if (url.includes('/oauth/access_token') && url.includes('fb_exchange_token=short-token')) {
        return jsonResponse({ access_token: 'long-token', expires_in: 5_184_000 });
      }
      if (url.includes('/me/permissions')) {
        return jsonResponse({
          data: [
            { permission: 'ads_read', status: 'granted' },
            { permission: 'ads_management', status: 'granted' }
          ]
        });
      }
      if (url.includes('/me?')) {
        return jsonResponse({ id: 'facebook-user-1', name: 'Ada Account' });
      }
      return jsonResponse({ error: { message: 'unexpected request' } }, 400);
    };

    const result = await exchangeFacebookOAuthCode({
      apiVersion: 'v25.0',
      appId: '123456',
      appSecret: 'app-secret',
      code: 'auth-code',
      redirectUri: FACEBOOK_OAUTH_REDIRECT_URI,
      requiredScopes: ['ads_read', 'ads_management'],
      fetch: fetchImpl
    });

    expect(result.success).toBe(true);
    expect(result.status).toBe('connected');
    expect(result.accessToken).toBe('long-token');
    expect(result.facebookUserId).toBe('facebook-user-1');
    expect(result.facebookUserName).toBe('Ada Account');
    expect(result.missingScopes).toEqual([]);
    expect(requestedUrls[0]).toContain('client_secret=app-secret');
    expect(requestedUrls[1]).toContain('grant_type=fb_exchange_token');
    expect(requestedUrls[2]).toContain('access_token=long-token');
    expect(requestedUrls[3]).toContain('fields=id%2Cname');
  });

  it('returns a permission-missing status when the granted token lacks ad permissions', async () => {
    const fetchImpl = async (input: string | URL | Request): Promise<Response> => {
      const url = String(input);
      if (url.includes('/oauth/access_token') && url.includes('code=auth-code')) {
        return jsonResponse({ access_token: 'short-token' });
      }
      if (url.includes('/oauth/access_token') && url.includes('fb_exchange_token=short-token')) {
        return jsonResponse({ access_token: 'long-token' });
      }
      if (url.includes('/me?')) {
        return jsonResponse({ id: 'facebook-user-1', name: 'Ada Account' });
      }
      return jsonResponse({
        data: [
          { permission: 'ads_read', status: 'granted' },
          { permission: 'ads_management', status: 'declined' }
        ]
      });
    };

    const result = await exchangeFacebookOAuthCode({
      apiVersion: 'v25.0',
      appId: '123456',
      appSecret: 'app-secret',
      code: 'auth-code',
      redirectUri: FACEBOOK_OAUTH_REDIRECT_URI,
      requiredScopes: ['ads_read', 'ads_management'],
      fetch: fetchImpl
    });

    expect(result.success).toBe(false);
    expect(result.status).toBe('permission-missing');
    expect(result.accessToken).toBeUndefined();
    expect(result.missingScopes).toEqual(['ads_management']);
    expect(result.error).toContain('ads_management');
  });

  it('refreshes an existing token with application credentials', async () => {
    const requestedUrls: string[] = [];
    const result = await refreshFacebookOAuth(
      { apiVersion: 'v25.0', accessToken: 'current-token' },
      { appId: '123456', appSecret: 'app-secret' },
      { fetch: createSuccessfulRefreshFetch(requestedUrls) }
    );

    expect(result.success).toBe(true);
    expect(result.accessToken).toBe('refreshed-token');
    expect(requestedUrls[0]).toContain('fb_exchange_token=current-token');
    expect(requestedUrls[0]).toContain('client_secret=app-secret');
    expect(requestedUrls[1]).toContain('/me/permissions');
    expect(requestedUrls[1]).toContain('access_token=refreshed-token');
    expect(requestedUrls[2]).toContain('/me?');
    expect(requestedUrls[2]).toContain('fields=id%2Cname');
  });

  it('returns an expired status when Meta rejects the refresh token as invalid', async () => {
    const result = await refreshFacebookOAuth(
      { apiVersion: 'v25.0', accessToken: 'current-token' },
      { appId: '123456', appSecret: 'app-secret' },
      {
        fetch: async () => jsonResponse({
          error: {
            message: 'Error validating access token: The session has been invalidated because the user changed their password. access_token=current-token client_secret=app-secret',
            code: 190,
            error_subcode: 460
          }
        }, 400)
      }
    );

    expect(result).toEqual(expect.objectContaining({
      success: false,
      status: 'expired'
    }));
    expect(result.error).toContain('190');
    expect(result.error).toContain('subcode 460');
    expect(result.error).toContain('access_token=<redacted>');
    expect(result.error).toContain('client_secret=<redacted>');
    expect(result.error).not.toContain('current-token');
    expect(result.error).not.toContain('app-secret');
  });

  it('does not require application credentials in the renderer request', () => {
    const request: FacebookOAuthRequest = { apiVersion: 'v25.0' };

    expect(request).not.toHaveProperty('appId');
    expect(request).not.toHaveProperty('appSecret');
  });

  it('uses Facebook Device Login to authorize and exchange a long-lived token', async () => {
    const requestedRequests: Array<{ url: string; method: string; body: string }> = [];
    const loadedUrls: string[] = [];
    const deviceWindow = createFakeDeviceLoginWindow(loadedUrls);
    const fetchImpl = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = String(input);
      const body = String(init?.body ?? '');
      requestedRequests.push({ url, method: init?.method ?? 'GET', body });
      if (url.includes('/device/login_status')) {
        expect(init?.method).toBe('POST');
        expect(body).toContain('access_token=123456%7Cclient-token');
        expect(body).toContain('code=device-code');
        return jsonResponse({ access_token: 'short-token' });
      }
      if (url.includes('/device/login')) {
        expect(init?.method).toBe('POST');
        expect(body).toContain('access_token=123456%7Cclient-token');
        expect(body).toContain('scope=ads_management%2Cbusiness_management%2Cpages_show_list%2Cpages_read_engagement');
        return jsonResponse({
          code: 'device-code',
          user_code: 'ABCD1234',
          verification_uri: 'https://www.facebook.com/device',
          expires_in: 60,
          interval: 0
        });
      }
      if (url.includes('/oauth/access_token') && url.includes('fb_exchange_token=short-token')) {
        return jsonResponse({ access_token: 'long-token', expires_in: 5_184_000 });
      }
      if (url.includes('/me/permissions')) {
        return jsonResponse({
          data: [
            { permission: 'ads_management', status: 'granted' },
            { permission: 'business_management', status: 'granted' },
            { permission: 'pages_show_list', status: 'granted' },
            { permission: 'pages_read_engagement', status: 'granted' }
          ]
        });
      }
      if (url.includes('/me?')) {
        return jsonResponse({ id: 'facebook-user-1', name: 'Ada Account' });
      }
      return jsonResponse({ error: { message: 'unexpected request' } }, 400);
    };

    const result = await authorizeFacebookOAuth(
      { apiVersion: 'v25.0' },
      { appId: '123456', appSecret: 'app-secret', clientToken: 'client-token' },
      {
        fetch: fetchImpl,
        createWindow: () => {
          throw new Error('旧 OAuth 弹窗不应被使用');
        },
        createDeviceLoginWindow: () => deviceWindow,
        sleep: async () => undefined
      }
    );

    expect(result.success).toBe(true);
    expect(result.status).toBe('connected');
    expect(result.accessToken).toBe('long-token');
    expect(result.facebookUserId).toBe('facebook-user-1');
    expect(result.facebookUserName).toBe('Ada Account');
    expect(deviceWindow.destroyed).toBe(true);
    expect(requestedRequests.map((request) => new URL(request.url).pathname)).toEqual([
      '/v25.0/device/login',
      '/v25.0/device/login_status',
      '/v25.0/oauth/access_token',
      '/v25.0/me/permissions',
      '/v25.0/me'
    ]);

    expect(loadedUrls).toHaveLength(1);
    const instructionHtml = decodeURIComponent(loadedUrls[0].replace('data:text/html;charset=utf-8,', ''));
    expect(instructionHtml).toContain('ABCD1234');
    expect(instructionHtml).toContain('https://www.facebook.com/device');
    expect(instructionHtml).not.toContain('app-secret');
    expect(instructionHtml).not.toContain('client-token');
  });

  it('requires a Client Token before starting Device Login', async () => {
    const result = await authorizeFacebookOAuth(
      { apiVersion: 'v25.0' },
      { appId: '123456', appSecret: 'app-secret' },
      {
        fetch: async () => {
          throw new Error('缺少 Client Token 时不应请求 Meta');
        },
        createWindow: () => {
          throw new Error('旧 OAuth 弹窗不应被使用');
        },
        createDeviceLoginWindow: () => createFakeDeviceLoginWindow([])
      }
    );

    expect(result.success).toBe(false);
    expect(result.status).toBe('disconnected');
    expect(result.error).toContain('Client Token');
  });

  it('redacts sensitive values embedded in OAuth error descriptions', () => {
    const redirectUri = FACEBOOK_OAUTH_REDIRECT_URI;
    const result = parseFacebookOAuthRedirect(
      `${redirectUri}?error=access_denied&state=expected-state&error_description=${encodeURIComponent(
        '授权失败 code=auth-code access_token=short-token client_secret=app-secret fb_exchange_token=current-token'
      )}`,
      redirectUri,
      'expected-state'
    );

    expect(result.type).toBe('error');
    if (result.type !== 'error') {
      throw new Error('Expected OAuth error redirect');
    }
    expect(result.error).toContain('code=<redacted>');
    expect(result.error).toContain('access_token=<redacted>');
    expect(result.error).toContain('client_secret=<redacted>');
    expect(result.error).toContain('fb_exchange_token=<redacted>');
    expect(result.error).not.toContain('auth-code');
    expect(result.error).not.toContain('short-token');
    expect(result.error).not.toContain('app-secret');
    expect(result.error).not.toContain('current-token');
  });

  it('redacts sensitive values from Meta OAuth refresh errors', async () => {
    const result = await refreshFacebookOAuth(
      { apiVersion: 'v25.0', accessToken: 'current-token' },
      { appId: '123456', appSecret: 'app-secret' },
      {
        fetch: async () => jsonResponse({
          error: {
            message: '失败 client_secret=app-secret fb_exchange_token=current-token access_token=long-token code=auth-code',
            code: 190
          }
        }, 400)
      }
    );

    expect(result.success).toBe(false);
    expect(result.error).toContain('client_secret=<redacted>');
    expect(result.error).toContain('fb_exchange_token=<redacted>');
    expect(result.error).not.toContain('app-secret');
    expect(result.error).not.toContain('current-token');
    expect(result.error).not.toContain('long-token');
    expect(result.error).not.toContain('auth-code');
  });

  it('builds a Cloudflare Worker server authorization start url', () => {
    const url = new URL(buildFacebookServerOAuthStartUrl({
      serverUrl: 'https://fb-auth.example.workers.dev',
      apiVersion: 'v25.0',
      state: 'state-1',
      scopes: ['ads_read', 'ads_management']
    }));

    expect(url.origin).toBe('https://fb-auth.example.workers.dev');
    expect(url.pathname).toBe('/facebook/oauth/start');
    expect(url.searchParams.get('api_version')).toBe('v25.0');
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('scope')).toBe('ads_read,ads_management');
    expect(url.searchParams.has('app_id')).toBe(false);
    expect(url.toString()).not.toContain('app-secret');
  });

  it('keeps the Worker as a code-only relay without App Secret or token exchange', () => {
    const source = readFileSync(new URL('../../../workers/facebook-oauth-worker.js', import.meta.url), 'utf8');

    expect(source).toContain('META_APP_ID');
    expect(source).not.toContain('META_APP_SECRET');
    expect(source).not.toContain('exchangeCodeForLongToken');
    expect(source).not.toContain('exchangeShortTokenForLongToken');
    expect(source).not.toContain('refreshAuthorization');
    expect(source).not.toContain("url.searchParams.get('app_id')");
    expect(source).not.toContain('client_secret: env.META_APP_SECRET');
  });

  it('parses a relayed authorization code from the Worker URL fragment', () => {
    const redirectUrl = [
      'https://fb-auth.example.workers.dev/facebook/oauth/done',
      '#state=state-1',
      '&code=authorization-code'
    ].join('');

    expect(parseFacebookServerOAuthRedirect(
      redirectUrl,
      'https://fb-auth.example.workers.dev',
      'state-1'
    )).toEqual({
      success: false,
      status: 'disconnected',
      authorizationCode: 'authorization-code',
      redirectUri: 'https://fb-auth.example.workers.dev/facebook/oauth/callback'
    });
  });

  it('exchanges a code received by the local loopback callback', async () => {
    const requestedUrls: string[] = [];
    const session = await createFacebookServerOAuthLoopbackSession(
      { apiVersion: 'v25.0', serverUrl: 'https://fb-auth.example.workers.dev' },
      TEST_APP_CREDENTIALS,
      {
        state: 'state-1',
        fetch: createSuccessfulServerCodeExchangeFetch(requestedUrls)
      }
    );
    const callbackUrl = new URL(session.desktopRedirectUri);
    callbackUrl.searchParams.set('state', 'state-1');
    callbackUrl.searchParams.set('code', 'authorization-code');

    const response = await fetch(callbackUrl);
    const result = await session.done;

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Facebook Authorization Complete');
    expect(result).toEqual(expect.objectContaining({
      success: true,
      status: 'connected',
      accessToken: 'long-token',
      facebookUserId: 'facebook-user-1'
    }));
    expect(requestedUrls[0]).toContain('redirect_uri=https%3A%2F%2Ffb-auth.example.workers.dev%2Ffacebook%2Foauth%2Fcallback');
  });

  it('exchanges a Worker-relayed authorization code locally', async () => {
    const loadedUrls: string[] = [];
    const requestedUrls: string[] = [];
    const authWindow = createFakeOAuthWindow(loadedUrls);
    const promise = authorizeFacebookServerOAuth(
      { apiVersion: 'v25.0', serverUrl: 'https://fb-auth.example.workers.dev' },
      TEST_APP_CREDENTIALS,
      {
        createWindow: () => authWindow,
        fetch: createSuccessfulServerCodeExchangeFetch(requestedUrls),
        state: 'state-1'
      }
    );
    await Promise.resolve();

    expect(loadedUrls).toHaveLength(1);
    expect(new URL(loadedUrls[0]).searchParams.get('scope'))
      .toBe('ads_management,business_management,pages_show_list,pages_read_engagement');
    expect(loadedUrls[0]).not.toContain('app_id=');
    expect(loadedUrls[0]).not.toContain('app-secret');

    authWindow.emit(
      'will-redirect',
      [
        'https://fb-auth.example.workers.dev/facebook/oauth/done',
        '#state=state-1',
        '&code=authorization-code'
      ].join('')
    );

    await expect(promise).resolves.toEqual(expect.objectContaining({
      success: true,
      status: 'connected',
      accessToken: 'long-token',
      facebookUserId: 'facebook-user-1',
      facebookUserName: 'Ada Account'
    }));
    expect(requestedUrls[0]).toContain('/oauth/access_token');
    expect(requestedUrls[0]).toContain('redirect_uri=https%3A%2F%2Ffb-auth.example.workers.dev%2Ffacebook%2Foauth%2Fcallback');
    expect(authWindow.destroyed).toBe(true);
  });

  it('waits for the Facebook home page to settle before reopening server authorization after 2FA', async () => {
    const loadedUrls: string[] = [];
    const authWindow = createFakeOAuthWindow(loadedUrls);
    const sleepCalls: number[] = [];
    const promise = authorizeFacebookServerOAuth(
      { apiVersion: 'v25.0', serverUrl: 'https://fb-auth.example.workers.dev' },
      TEST_APP_CREDENTIALS,
      {
        createWindow: () => authWindow,
        fetch: createSuccessfulServerCodeExchangeFetch([]),
        state: 'state-1',
        sleep: async (ms: number) => {
          sleepCalls.push(ms);
        }
      }
    );
    await Promise.resolve();

    expect(loadedUrls).toHaveLength(1);
    authWindow.emit('will-navigate', 'https://www.facebook.com/');
    await Promise.resolve();

    expect(loadedUrls).toHaveLength(1);
    expect(sleepCalls).toEqual([]);

    authWindow.emit('did-navigate', 'https://www.facebook.com/');
    await Promise.resolve();
    await Promise.resolve();

    expect(loadedUrls).toHaveLength(2);
    expect(loadedUrls[1]).toBe(loadedUrls[0]);
    expect(sleepCalls).toEqual([5000]);

    authWindow.emit(
      'will-redirect',
      [
        'https://fb-auth.example.workers.dev/facebook/oauth/done',
        '#state=state-1',
        '&code=authorization-code'
      ].join('')
    );

    await expect(promise).resolves.toEqual(expect.objectContaining({
      success: true,
      status: 'connected',
      accessToken: 'long-token'
    }));
    expect(authWindow.destroyed).toBe(true);
  });

  it('ignores Electron aborted page-load errors while server authorization is still navigating', async () => {
    const loadedUrls: string[] = [];
    const authWindow = createFakeOAuthWindow(loadedUrls, {
      loadErrors: [new Error(" (-3) loading 'https://www.facebook.com/'")]
    });
    const promise = authorizeFacebookServerOAuth(
      { apiVersion: 'v25.0', serverUrl: 'https://fb-auth.example.workers.dev' },
      TEST_APP_CREDENTIALS,
      {
        createWindow: () => authWindow,
        fetch: createSuccessfulServerCodeExchangeFetch([]),
        state: 'state-1'
      }
    );
    await Promise.resolve();
    await Promise.resolve();

    expect(loadedUrls).toHaveLength(1);
    expect(authWindow.destroyed).toBe(false);

    authWindow.emit(
      'will-redirect',
      [
        'https://fb-auth.example.workers.dev/facebook/oauth/done',
        '#state=state-1',
        '&code=authorization-code'
      ].join('')
    );

    await expect(promise).resolves.toEqual(expect.objectContaining({
      success: true,
      status: 'connected',
      accessToken: 'long-token'
    }));
    expect(authWindow.destroyed).toBe(true);
  });

  it('logs Facebook session cookie diagnostics with selected cookie values during server authorization', async () => {
    const loadedUrls: string[] = [];
    const logEntries: Array<{ message: string; data: Record<string, unknown> }> = [];
    const authWindow = createFakeOAuthWindow(loadedUrls, {
      cookies: [
        { name: 'c_user', value: 'user-cookie-value', domain: '.facebook.com' },
        { name: 'xs', value: 'xs-cookie-value', domain: '.facebook.com' },
        { name: 'datr', value: 'datr-cookie-value', domain: '.facebook.com' }
      ]
    });
    const promise = authorizeFacebookServerOAuth(
      { apiVersion: 'v25.0', serverUrl: 'https://fb-auth.example.workers.dev' },
      TEST_APP_CREDENTIALS,
      {
        createWindow: () => authWindow,
        fetch: createSuccessfulServerCodeExchangeFetch([]),
        state: 'state-1',
        logger: {
          info(message: string, data?: unknown) {
            logEntries.push({ message, data: data as Record<string, unknown> });
          }
        },
        sleep: async () => {}
      }
    );
    await Promise.resolve();

    authWindow.emit('did-navigate', 'https://www.facebook.com/');
    await Promise.resolve();
    await Promise.resolve();

    authWindow.emit(
      'did-finish-load',
      'https://www.facebook.com/login.php?skip_api_login=1&next=https%3A%2F%2Fwww.facebook.com%2Fv25.0%2Fdialog%2Foauth'
    );
    await Promise.resolve();
    await Promise.resolve();

    const diagnostics = logEntries.filter((entry) =>
      entry.message === 'Facebook Cloudflare Worker OAuth Cookie 诊断'
    );
    expect(diagnostics).toHaveLength(2);
    expect(logEntries).toContainEqual({
      message: 'Facebook Cloudflare Worker OAuth 弹窗进入首页，等待登录态后重新打开授权对话框，第 1 次重试（共 2 次，每次 5 秒）',
      data: expect.objectContaining({
        retry: 1,
        delayMs: 5_000
      })
    });
    expect(diagnostics[0].data).toEqual(expect.objectContaining({
      page: 'facebook-home',
      event: 'did-navigate',
      cookieCount: 3,
      hasCUser: true,
      hasXs: true,
      hasFr: false,
      hasDatr: true,
      names: ['c_user', 'datr', 'xs'],
      selectedValues: {
        c_user: 'user-cookie-value',
        datr: 'datr-cookie-value',
        xs: 'xs-cookie-value'
      }
    }));

    authWindow.emit(
      'will-redirect',
      [
        'https://fb-auth.example.workers.dev/facebook/oauth/done',
        '#state=state-1',
        '&code=authorization-code'
      ].join('')
    );

    await expect(promise).resolves.toEqual(expect.objectContaining({
      success: true,
      status: 'connected',
      accessToken: 'long-token'
    }));
  });

  it('refreshes a web authorization token locally', async () => {
    const requestedUrls: string[] = [];
    const result = await refreshFacebookServerOAuth(
      {
        apiVersion: 'v25.0',
        accessToken: 'current-token'
      },
      TEST_APP_CREDENTIALS,
      {
        fetch: createSuccessfulRefreshFetch(requestedUrls)
      }
    );

    expect(result.success).toBe(true);
    expect(result.accessToken).toBe('refreshed-token');
    expect(requestedUrls[0]).toContain('https://graph.facebook.com/v25.0/oauth/access_token');
    expect(requestedUrls.join('\n')).not.toContain('fb-auth.example.workers.dev/facebook/oauth/refresh');
  });

  it('returns local web authorization refresh errors without leaking sensitive values', async () => {
    const result = await refreshFacebookServerOAuth(
      {
        apiVersion: 'v25.0',
        accessToken: 'current-token'
      },
      TEST_APP_CREDENTIALS,
      {
        fetch: async () => {
          return jsonResponse({
            error: { message: '失败 access_token=current-token client_secret=app-secret' }
          }, 400);
        }
      }
    );

    expect(result.success).toBe(false);
    expect(result.status).toBe('disconnected');
    expect(result.error).toContain('access_token=<redacted>');
    expect(result.error).toContain('client_secret=<redacted>');
    expect(result.error).not.toContain('current-token');
    expect(result.error).not.toContain('app-secret');
  });

});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function createSuccessfulRefreshFetch(requestedUrls: string[]) {
  return async (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.includes('/oauth/access_token') && url.includes('fb_exchange_token=current-token')) {
      return jsonResponse({ access_token: 'refreshed-token', expires_in: 5_184_000 });
    }
    if (url.includes('/me/permissions')) {
      return jsonResponse({
        data: [
          { permission: 'ads_read', status: 'granted' },
          { permission: 'ads_management', status: 'granted' },
          { permission: 'business_management', status: 'granted' },
          { permission: 'pages_show_list', status: 'granted' },
          { permission: 'pages_read_engagement', status: 'granted' }
        ]
      });
    }
    if (url.includes('/me?')) {
      return jsonResponse({ id: 'facebook-user-1', name: 'Ada Account' });
    }
    return jsonResponse({ error: { message: 'unexpected request' } }, 400);
  };
}

function createSuccessfulServerCodeExchangeFetch(requestedUrls: string[]) {
  return async (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.includes('/oauth/access_token') && url.includes('code=authorization-code')) {
      return jsonResponse({ access_token: 'short-token' });
    }
    if (url.includes('/oauth/access_token') && url.includes('fb_exchange_token=short-token')) {
      return jsonResponse({ access_token: 'long-token', expires_in: 5_184_000 });
    }
    if (url.includes('/me/permissions')) {
      return jsonResponse({
        data: [
          { permission: 'ads_management', status: 'granted' },
          { permission: 'business_management', status: 'granted' },
          { permission: 'pages_show_list', status: 'granted' },
          { permission: 'pages_read_engagement', status: 'granted' }
        ]
      });
    }
    if (url.includes('/me?')) {
      return jsonResponse({ id: 'facebook-user-1', name: 'Ada Account' });
    }
    return jsonResponse({ error: { message: 'unexpected request' } }, 400);
  };
}

function createFakeDeviceLoginWindow(loadedUrls: string[]) {
  return {
    destroyed: false,
    async loadURL(url: string) {
      loadedUrls.push(url);
    },
    close() {
      this.destroyed = true;
    },
    isDestroyed() {
      return this.destroyed;
    },
    setMenuBarVisibility() {},
    on() {}
  };
}

function createFakeOAuthWindow(
  loadedUrls: string[],
  options: {
    cookies?: Array<{ name: string; value?: string; domain?: string }>;
    loadErrors?: Error[];
  } = {}
) {
  const listeners: Record<string, Array<(_event: unknown, url?: string) => void>> = {};
  let currentUrl = '';
  return {
    destroyed: false,
    async loadURL(url: string) {
      loadedUrls.push(url);
      currentUrl = url;
      const loadError = options.loadErrors?.shift();
      if (loadError) {
        throw loadError;
      }
    },
    close() {
      this.destroyed = true;
    },
    isDestroyed() {
      return this.destroyed;
    },
    setMenuBarVisibility() {},
    on(event: 'closed', listener: () => void) {
      listeners[event] = listeners[event] ?? [];
      listeners[event].push(listener);
    },
    emit(event: string, url?: string) {
      if (url) {
        currentUrl = url;
      }
      for (const listener of listeners[event] ?? []) {
        listener({}, url);
      }
    },
    webContents: {
      getURL: () => currentUrl,
      on(event: string, listener: (_event: unknown, url?: string) => void) {
        listeners[event] = listeners[event] ?? [];
        listeners[event].push(listener);
      },
      session: {
        cookies: {
          async get() {
            return options.cookies ?? [];
          }
        }
      }
    }
  };
}
