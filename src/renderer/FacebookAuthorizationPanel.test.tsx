import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FacebookAuthorizationPanel } from './FacebookAuthorizationPanel.js';

const noop = () => undefined;

describe('FacebookAuthorizationPanel', () => {
  it('shows web login, device, and Access Token authorization modes when not authorized', () => {
    const html = renderPanel();

    expect(html).toContain('授权方式');
    expect(html.indexOf('网页登录授权')).toBeLessThan(html.indexOf('设备授权'));
    expect(html.indexOf('设备授权')).toBeLessThan(html.indexOf('Access Token'));
    expect(html).toContain('授权状态：未连接');
    expect(html).toContain('使用 设备授权');
    expect(countOccurrences(html, '使用 设备授权')).toBe(1);
    expect(html).not.toContain('Facebook 用户');
    expect(html).not.toContain('过期时间');
    expect(html).not.toContain('刷新授权');
    expect(html).not.toContain('重新授权');
    expect(html).not.toContain('退出授权');
    expectNoSensitiveCredentialInputs(html);
  });

  it('shows the Cloudflare Worker server authorization form', () => {
    const html = renderPanel({
      authorizationMode: 'facebook-server',
      serverOAuthConfigured: true,
      serverOAuthAuthorizationUrl: 'https://tight-union-15cf.15813213681.workers.dev/facebook/oauth/start?state=test'
    });

    expect(html).not.toContain('Cloudflare Worker 地址');
    expect(html).not.toContain('fb-auth.example.workers.dev');
    expect(html).not.toContain('tight-union-15cf.15813213681.workers.dev');
    expect(html).toContain('生成授权链接');
    expect(html).toContain('复制授权链接');
    expect(html).toContain('授权状态：未连接');
    expect(html).not.toContain('使用 设备授权');
    expect(html).not.toContain('App ID');
    expect(html).not.toContain('App Secret');
  });

  it('shows the Access Token input on the right-hand authorization mode', () => {
    const html = renderPanel({
      authorizationMode: 'access-token',
      accessToken: 'manual-token'
    });

    expect(html).toContain('<span>Access Token</span>');
    expect(html).toContain('value="manual-token"');
    expect(html).toContain('保存 Access Token');
    expect(html.indexOf('设备授权')).toBeLessThan(html.indexOf('Access Token'));
    expect(html).not.toContain('使用 设备授权');
    expect(html).not.toContain('生成授权链接');
    expect(html).not.toContain('App ID');
    expect(html).not.toContain('App Secret');
  });

  it('disables login and shows the developer configuration error when Meta App is not configured', () => {
    const html = renderPanel({
      appConfigured: false,
      appError: '软件未配置 Meta App Client Token'
    });

    expect(html).toContain('软件未配置 Meta App Client Token');
    expect(html).toContain('<button type="button" disabled="">使用 设备授权</button>');
  });

  it('shows the connected user, Beijing expiry, and authorization actions', () => {
    const html = renderPanel({
      status: 'connected',
      facebookUserName: 'Ada Account',
      expiresAt: '2026-08-11T06:48:49.349Z'
    });

    expect(html).toContain('Facebook 用户：Ada Account');
    expect(html).toContain('授权状态：已连接｜过期时间：2026-08-11 14:48:49');
    expect(html).toContain('刷新授权');
    expect(html).toContain('重新授权');
    expect(html).toContain('退出授权');
    expect(html).toContain('查询权限');
    expect(html).toContain('查询商务资产');
    expect(html).toContain('查询公共主页');
    expect(html.indexOf('查询权限')).toBeLessThan(html.indexOf('查询商务资产'));
    expect(html.indexOf('查询商务资产')).toBeLessThan(html.indexOf('查询公共主页'));
    expect(html).toContain('<button type="button">查询公共主页</button>');
    expect(html).toContain('<button class="danger-action-button" type="button">退出授权</button>');
    expect(countOccurrences(html, '刷新授权')).toBe(1);
    expect(countOccurrences(html, '重新授权')).toBe(1);
    expect(countOccurrences(html, '退出授权')).toBe(1);
    expect(html).not.toContain('使用 设备授权');
    expectNoSensitiveCredentialInputs(html);
  });

  it('shows expired and permission-missing states with authorization actions', () => {
    const expiredHtml = renderPanel({
      status: 'expired',
      expiresAt: '2026-06-14T00:00:00.000Z'
    });
    const permissionMissingHtml = renderPanel({ status: 'permission-missing' });

    expect(expiredHtml).toContain('授权状态：Token 已过期');
    expect(expiredHtml).toContain('重新授权');
    expect(permissionMissingHtml).toContain('授权状态：权限不足');
    expect(permissionMissingHtml).toContain('重新授权');
    expect(permissionMissingHtml).toContain('当前授权缺少 pages_show_list、pages_read_engagement 或其他必需权限，请重新授权后再查询。');
    expect(permissionMissingHtml).toContain('<button type="button">查询权限</button>');
    expect(permissionMissingHtml).toContain('<button type="button" disabled="">查询商务资产</button>');
    expect(permissionMissingHtml).toContain('<button type="button" disabled="">查询公共主页</button>');
  });

  it('disables authorization actions while busy', () => {
    const html = renderPanel({ status: 'connected', busy: true });

    expect(countOccurrences(html, 'disabled=""')).toBe(6);
  });
});

function renderPanel(
  props: Partial<Parameters<typeof FacebookAuthorizationPanel>[0]> = {}
): string {
  return renderToStaticMarkup(
      <FacebookAuthorizationPanel
      authorizationMode="facebook-device"
      accessToken=""
      serverOAuthConfigured={false}
      serverOAuthAuthorizationUrl=""
      serverOAuthWaiting={false}
      appConfigured={true}
      appError=""
      status="disconnected"
      facebookUserName=""
      expiresAt=""
      busy={false}
      onSelectMode={noop}
      onAccessTokenChange={noop}
      onSaveAccessToken={noop}
      onLogin={noop}
      onServerLogin={noop}
      onCopyServerOAuthAuthorizationUrl={noop}
      onRefresh={noop}
      onLogout={noop}
      onListPermissions={noop}
      onListBusinesses={noop}
      onListPages={noop}
      {...props}
    />
  );
}

function expectNoSensitiveCredentialInputs(html: string): void {
  expect(html).not.toContain('<input');
  expect(html).not.toContain('App ID');
  expect(html).not.toContain('App Secret');
}

function countOccurrences(text: string, pattern: string): number {
  return text.split(pattern).length - 1;
}
