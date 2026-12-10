import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ipcSource = readFileSync(new URL('./ipc.ts', import.meta.url), 'utf8');
const mainSource = readFileSync(new URL('./main.ts', import.meta.url), 'utf8');

describe('IPC logging integration', () => {
  it('passes the application logger into IPC registration and wraps handlers', () => {
    expect(mainSource).toContain('registerIpcHandlers(logger, metaApiDebugLogger, {');
    expect(ipcSource).toContain('export function registerIpcHandlers(');
    expect(ipcSource).toContain('withIpcErrorLogging(logger, channel, (event, ...args) => {');
    expect(ipcSource).toContain('assertTrustedIpcEvent(event, securityContext)');
  });

  it('persists each execution log before sending it to the renderer', () => {
    const persistIndex = ipcSource.indexOf('persistExecutionLog(logger, log)');
    const sendIndex = ipcSource.indexOf("event.sender.send('automation:execution-log', log)");

    expect(persistIndex).toBeGreaterThanOrEqual(0);
    expect(sendIndex).toBeGreaterThan(persistIndex);
  });

  it('keeps full Meta API diagnostics out of the regular file logger', () => {
    expect(ipcSource).not.toContain("logger.warning('Meta API 限流响应诊断'");
    expect(ipcSource).not.toContain('metaRateLimitDiagnostics: retry.diagnostics');
    expect(ipcSource).toContain("event.sender.send('automation:meta-api-debug', entry)");
    expect(ipcSource).toContain('metaApiDebugLogger.write(entry)');
  });

  it('writes sanitized Facebook OAuth status to the local file logger', () => {
    expect(ipcSource).toContain("logger.info('Facebook OAuth 授权开始'");
    expect(ipcSource).toContain("logger.info('Facebook OAuth 授权结束'");
    expect(ipcSource).toContain("logger.info('Facebook OAuth 刷新开始'");
    expect(ipcSource).toContain("logger.info('Facebook OAuth 刷新结束'");
    expect(ipcSource.match(/appId: credentials\.appId/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(ipcSource).toContain('status: result.status');
    expect(ipcSource).toContain('success: result.success');
    expect(ipcSource).toContain('facebookUserId: result.facebookUserId ??');
    expect(ipcSource).toContain('facebookUserName: result.facebookUserName ??');
    expect(ipcSource).toContain('missingScopes: result.missingScopes ?? []');
    expect(ipcSource).toContain('expiresAt: result.expiresAt ?? null');
    expect(ipcSource).not.toContain('request.appId');
    expect(ipcSource).not.toContain('request.appSecret');
    expect(ipcSource).not.toContain('credentials.appSecret');
    expect(ipcSource).not.toContain('request.accessToken');
    expect(ipcSource).not.toContain('accessToken: result.accessToken');
  });

  it('writes file-only user actions and Meta query results through IPC', () => {
    expect(ipcSource).toContain("handle('automation:log-user-action'");
    expect(ipcSource).toContain('logUserAction(logger, request.action, request.details)');
    expect(ipcSource).toContain("logger.info('Meta API 广告账户查询开始'");
    expect(ipcSource).toContain("logger.info('Meta API 广告账户查询结束'");
    expect(ipcSource).toContain("logger.warning('Meta API 广告账户查询失败'");
    expect(ipcSource).toContain("handle('automation:list-businesses'");
    expect(ipcSource).toContain('metaApiRuntime.assets.listBusinesses(runtimeConfig)');
    expect(ipcSource).toContain("logger.info('Meta API Business 资产查询开始'");
    expect(ipcSource).toContain("logger.info('Meta API Business 资产查询结束'");
    expect(ipcSource).toContain("logger.warning('Meta API Business 资产查询失败'");
    expect(ipcSource).toContain('businesses: buildBusinessLogItems(businesses)');
    expect(ipcSource).toContain("handle('automation:list-pages'");
    expect(ipcSource).toContain('metaApiRuntime.assets.listPages(runtimeConfig)');
    expect(ipcSource).toContain("logger.info('Meta API Page 查询开始'");
    expect(ipcSource).toContain("logger.info('Meta API Page 查询结束'");
    expect(ipcSource).toContain("logger.warning('Meta API Page 查询失败'");
    expect(ipcSource).toContain('pages: buildPageLogItems(pages)');
    expect(ipcSource).toContain("handle('automation:get-page-details'");
    expect(ipcSource).toContain('metaApiRuntime.assets.getPageDetails(runtimeConfig, payload.pageId)');
    expect(ipcSource).toContain("logger.info('Meta API Page 资料查询开始'");
    expect(ipcSource).toContain("logger.info('Meta API Page 资料查询结束'");
    expect(ipcSource).toContain("logger.warning('Meta API Page 资料查询失败'");
    expect(ipcSource).toContain('pageDetails: buildPageDetailsLogItem(details)');
    expect(ipcSource).toContain("logger.info('Meta API 源对象查询开始'");
    expect(ipcSource).toContain("logger.info('Meta API 源对象查询结束'");
    expect(ipcSource).toContain("logger.warning('Meta API 源对象查询失败'");
    expect(ipcSource).toContain('authorizationMode: runtimeConfig.authorizationMode');
    expect(ipcSource).toContain('returnedCount: accounts.length');
    expect(ipcSource).toContain('returnedCount: sourceObjects.length');
    expect(ipcSource).not.toContain('accessToken: business');
    expect(ipcSource).not.toContain('pageAccessToken');
  });

  it('records authorization mode and result context for Facebook authorization actions', () => {
    expect(ipcSource).toContain("authorizationMode: 'facebook-device'");
    expect(ipcSource).toContain("authorizationMode: 'facebook-server'");
    expect(ipcSource).toContain("logger.info('本机 Facebook 授权清除开始'");
    expect(ipcSource).toContain("logger.info('本机 Facebook 授权清除结束'");
    expect(ipcSource).toContain('success: result.success');
    expect(ipcSource).toContain('status: result.status');
    expect(ipcSource).toContain('facebookUserId: result.facebookUserId ??');
    expect(ipcSource).toContain('facebookUserName: result.facebookUserName ??');
    expect(ipcSource).toContain('missingScopes: result.missingScopes ?? []');
    expect(ipcSource).not.toContain('accessToken: result.accessToken');
  });

  it('loads local Facebook app credentials and persists successful authorization results', () => {
    expect(ipcSource).toContain('loadFacebookAppCredentials(facebookAppSearchDirs)');
    expect(ipcSource).toContain('const facebookAppSearchDirs = [');
    expect(ipcSource).toContain('process.cwd()');
    expect(ipcSource).toContain('dirname(process.execPath)');
    expect(ipcSource).toContain('process.resourcesPath');
    expect(ipcSource).toContain('const softwareConfigDir = getSoftwareConfigDir();');
    expect(ipcSource).toContain('const localConfigSearchDirs = uniqueStrings([');
    expect(ipcSource).toContain("handle('automation:save-local-config'");
    expect(ipcSource).toContain('const nextLocalConfig: LocalStartupConfig = {');
    expect(ipcSource).toContain('nextLocalConfig.metaApp = existingLocalConfig.metaApp;');
    expect(ipcSource).toContain('saveLocalStartupConfig(softwareConfigDir, nextLocalConfig)');
    expect(ipcSource).toContain("handle('automation:facebook-authorization-load'");
    expect(ipcSource).toContain("handle('automation:facebook-app-status'");
    expect(ipcSource).toContain("handle('automation:facebook-oauth-refresh'");
    expect(ipcSource).toContain("handle('automation:facebook-authorization-clear'");
    expect(ipcSource).toContain("error: '软件未配置 Meta App'");
    expect(ipcSource).toContain('const authorizationState = toFacebookAuthorizationState(result);');
    expect(ipcSource).toContain('await saveLocalStartupConfig(softwareConfigDir, {');
    expect(ipcSource).toContain('return readFacebookAuthorizationFromLocalConfig(softwareConfigDir);');
    expect(ipcSource).toContain("logger.info('本机 Facebook 授权清除开始'");
    expect(ipcSource).toContain('await clearFacebookAuthorizationFromLocalConfig(softwareConfigDir);');
    expect(ipcSource).toContain("logger.info('本机 Facebook 授权清除结束'");
  });

  it('does not merge Meta App credentials into runtime config', () => {
    expect(ipcSource).toContain('nextLocalConfig.metaApp = existingLocalConfig.metaApp;');
    expect(ipcSource).toContain('metaApp: {');
    expect(ipcSource).not.toContain('defaults.metaApp');
    expect(ipcSource).not.toContain('config.metaApp');
  });
});
