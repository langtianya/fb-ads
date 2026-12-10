import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('preload stop execution api', () => {
  it('exposes the custom Meta API request through a typed IPC bridge', () => {
    const source = readFileSync(new URL('./preload.ts', import.meta.url), 'utf8');
    expect(source).toContain('sendCustomMetaApiRequest(config: AutomationConfig, request: CustomMetaApiRequest): Promise<unknown>;');
    expect(source).toContain("ipcRenderer.invoke('automation:send-custom-meta-api-request', { config, request })");
  });
  it('exposes the current-permissions query through a typed IPC bridge', () => {
    const source = readFileSync(new URL('./preload.ts', import.meta.url), 'utf8');

    expect(source).toContain('listPermissions(config: AutomationConfig): Promise<FacebookPermission[]>;');
    expect(source).toContain('listPermissions: (config) =>');
    expect(source).toContain("ipcRenderer.invoke('automation:list-permissions', config)");
  });

  it('exposes the Business query through a typed IPC bridge', () => {
    const source = readFileSync(new URL('./preload.ts', import.meta.url), 'utf8');

    expect(source).toContain('listBusinesses(config: AutomationConfig): Promise<BusinessPortfolio[]>;');
    expect(source).toContain('listBusinesses: (config) =>');
    expect(source).toContain("ipcRenderer.invoke('automation:list-businesses', config)");
  });

  it('exposes the Page query through a typed IPC bridge', () => {
    const source = readFileSync(new URL('./preload.ts', import.meta.url), 'utf8');

    expect(source).toContain('listPages(config: AutomationConfig): Promise<FacebookPageAsset[]>;');
    expect(source).toContain('listPages: (config) =>');
    expect(source).toContain("ipcRenderer.invoke('automation:list-pages', config)");
  });

  it('exposes Page details without exposing a Page Access Token', () => {
    const source = readFileSync(new URL('./preload.ts', import.meta.url), 'utf8');

    expect(source).toContain('getPageDetails(config: AutomationConfig, pageId: string): Promise<FacebookPageDetails>;');
    expect(source).toContain('getPageDetails: (config, pageId) =>');
    expect(source).toContain("ipcRenderer.invoke('automation:get-page-details', { config, pageId })");
    expect(source).not.toContain('pageAccessToken');
  });

  it('exposes stopExecution through the automation bridge', () => {
    const source = readFileSync(new URL('./preload.ts', import.meta.url), 'utf8');

    expect(source).toContain('stopExecution(): Promise<StopExecutionResponse>;');
    expect(source).toContain('stopExecution: () =>');
    expect(source).toContain("ipcRenderer.invoke('automation:stop-execution')");
  });

  it('exposes Facebook OAuth through the automation bridge without leaking ipcRenderer', () => {
    const source = readFileSync(new URL('./preload.ts', import.meta.url), 'utf8');

    expect(source).toContain('UserActionLogRequest');
    expect(source).toContain('logUserAction(request: UserActionLogRequest): Promise<void>;');
    expect(source).toContain('logUserAction: (request) =>');
    expect(source).toContain("ipcRenderer.invoke('automation:log-user-action', request)");
    expect(source).toContain('saveLocalStartupConfig(config: AutomationConfig): Promise<void>;');
    expect(source).toContain('saveLocalStartupConfig: (config) =>');
    expect(source).toContain("ipcRenderer.invoke('automation:save-local-config', config)");
    expect(source).toContain('loadFacebookAuthorization(): Promise<FacebookAuthorizationState | null>;');
    expect(source).toContain('getFacebookAppStatus(): Promise<FacebookAppStatus>;');
    expect(source).toContain('facebookOAuth(request: FacebookOAuthRequest): Promise<FacebookOAuthResult>;');
    expect(source).toContain('facebookServerOAuth(request: FacebookServerOAuthRequest): Promise<FacebookOAuthResult>;');
    expect(source).toContain('refreshFacebookOAuth(request: FacebookOAuthRefreshRequest): Promise<FacebookOAuthResult>;');
    expect(source).toContain('refreshFacebookServerOAuth(request: FacebookServerOAuthRefreshRequest): Promise<FacebookOAuthResult>;');
    expect(source).toContain('clearFacebookAuthorization(): Promise<void>;');
    expect(source).toContain('loadFacebookAuthorization: () =>');
    expect(source).toContain("ipcRenderer.invoke('automation:facebook-authorization-load')");
    expect(source).toContain('getFacebookAppStatus: () =>');
    expect(source).toContain("ipcRenderer.invoke('automation:facebook-app-status')");
    expect(source).toContain("ipcRenderer.invoke('automation:external-graph-api-status')");
    expect(source).toContain("ipcRenderer.on('automation:external-graph-api-status'");
    expect(source).toContain('facebookOAuth: (request) =>');
    expect(source).toContain("ipcRenderer.invoke('automation:facebook-oauth', request)");
    expect(source).toContain('facebookServerOAuth: (request) =>');
    expect(source).toContain("ipcRenderer.invoke('automation:facebook-server-oauth', request)");
    expect(source).toContain('refreshFacebookOAuth: (request) =>');
    expect(source).toContain("ipcRenderer.invoke('automation:facebook-oauth-refresh', request)");
    expect(source).toContain('refreshFacebookServerOAuth: (request) =>');
    expect(source).toContain("ipcRenderer.invoke('automation:facebook-server-oauth-refresh', request)");
    expect(source).toContain('clearFacebookAuthorization: () =>');
    expect(source).toContain("ipcRenderer.invoke('automation:facebook-authorization-clear')");
    expect(source).not.toContain('appSecret');
    expect(source).not.toContain('MetaAppConfig');
  });
});
