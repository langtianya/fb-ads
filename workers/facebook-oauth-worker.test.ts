import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Cloudflare Worker Facebook OAuth template', () => {
  it('serves the home page in English by default and supports an explicit Chinese switch', async () => {
    const workerModule = await import('./facebook-oauth-worker.js');
    const worker = workerModule.default as {
      fetch(request: Request, env: Record<string, string>): Promise<Response>;
    };

    const defaultResponse = await worker.fetch(new Request('https://example.workers.dev/'), {});
    const defaultHome = await defaultResponse.text();
    expect(defaultResponse.status).toBe(200);
    expect(defaultHome).toContain('<html lang="en">');
    expect(defaultHome).toContain('Meta Advertising Management Desktop Tool');
    expect(defaultHome).toContain('href="/?lang=zh-CN"');
    expect(defaultHome).not.toContain('apps.microsoft.com');

    const chineseResponse = await worker.fetch(
      new Request('https://example.workers.dev/?lang=zh-CN'),
      {}
    );
    const chineseHome = await chineseResponse.text();
    expect(chineseResponse.status).toBe(200);
    expect(chineseHome).toContain('<html lang="zh-CN">');
    expect(chineseHome).toContain('Meta广告管理桌面工具');
    expect(chineseHome).toContain('href="/" lang="en">English</a>');
    expect(chineseHome).not.toContain('apps.microsoft.com');

    const staticHome = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
    expect(staticHome).toContain('<html lang="en">');
    expect(staticHome).toContain('href="/?lang=zh-CN"');
  });

  it('documents a code-only relay without App Secret or token endpoints', () => {
    const source = readFileSync(new URL('./facebook-oauth-worker.js', import.meta.url), 'utf8');

    expect(source).toContain('/facebook/oauth/start');
    expect(source).toContain('/facebook/oauth/callback');
    expect(source).toContain('/facebook/oauth/done');
    expect(source).not.toContain('/facebook/oauth/refresh');
    expect(source).toContain('META_APP_ID');
    expect(source).not.toContain('META_APP_SECRET');
    expect(source).not.toContain('REQUIRED_SCOPES');
    expect(source).toContain('<strong>pages_read_engagement:</strong>');
    expect(source).not.toContain('exchangeCodeForLongToken');
    expect(source).not.toContain('exchangeShortTokenForLongToken');
    expect(source).not.toContain('https://graph.facebook.com');
    expect(source).not.toContain('app-secret');
    expect(source).not.toContain('access-token');
  });

  it('relays only the one-time authorization code to the local callback', async () => {
    const workerModule = await import('./facebook-oauth-worker.js');
    const worker = workerModule.default as {
      fetch(request: Request, env: Record<string, string>): Promise<Response>;
    };
    const startUrl = new URL('https://example.workers.dev/facebook/oauth/start');
    startUrl.searchParams.set('api_version', 'v25.0');
    startUrl.searchParams.set('scope', 'ads_management');
    startUrl.searchParams.set('state', 'desktop-state');
    startUrl.searchParams.set('desktop_redirect_uri', 'http://127.0.0.1:54321/facebook/oauth/complete');

    const startResponse = await worker.fetch(new Request(startUrl), { META_APP_ID: '123456' });
    const facebookUrl = new URL(startResponse.headers.get('location') ?? '');
    expect(facebookUrl.searchParams.get('client_id')).toBe('123456');
    expect(facebookUrl.searchParams.get('scope')).toBe('ads_management');

    const callbackUrl = new URL('https://example.workers.dev/facebook/oauth/callback');
    callbackUrl.searchParams.set('state', facebookUrl.searchParams.get('state') ?? '');
    callbackUrl.searchParams.set('code', 'one-time-code');
    const callbackResponse = await worker.fetch(new Request(callbackUrl), {});
    const desktopUrl = new URL(callbackResponse.headers.get('location') ?? '');

    expect(desktopUrl.origin).toBe('http://127.0.0.1:54321');
    expect(desktopUrl.pathname).toBe('/facebook/oauth/complete');
    expect(desktopUrl.searchParams.get('state')).toBe('desktop-state');
    expect(desktopUrl.searchParams.get('code')).toBe('one-time-code');
    expect(desktopUrl.searchParams.has('access_token')).toBe(false);
  });

  it('serves English privacy by default and Chinese privacy from privacy-zh.html', () => {
    const source = readFileSync(new URL('./facebook-oauth-worker.js', import.meta.url), 'utf8');
    const defaultPrivacy = readFileSync(new URL('./privacy.html', import.meta.url), 'utf8');
    const chinesePrivacy = readFileSync(new URL('./privacy-zh.html', import.meta.url), 'utf8');

    expect(defaultPrivacy).toContain('<html lang="en">');
    expect(defaultPrivacy).toContain('Facebook Ads Automation Privacy Policy');
    expect(defaultPrivacy).not.toContain('Facebook广告自动化隐私政策');

    expect(chinesePrivacy).toContain('<html lang="zh-CN">');
    expect(chinesePrivacy).toContain('Facebook广告自动化隐私政策');

    expect(source).toContain("url.pathname === '/privacy.html'");
    expect(source).toContain("'/privacy-zh.html'");
    expect(source).toContain("isChinesePrivacyPath(url.pathname)");
    expect(source).toContain('PRIVACY_POLICY_EN_HTML');
    expect(source).toContain('PRIVACY_POLICY_ZH_CN_HTML');
  });
});
