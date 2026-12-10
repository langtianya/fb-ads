import type { IpcMainInvokeEvent } from 'electron';
import { app, dialog, ipcMain, shell } from 'electron';
import { AsyncLocalStorage } from 'node:async_hooks';
import { AuthorizationProfiles } from './services/authorizationProfiles.js';
import { queryImportedAccounts } from './services/excelBatch/queryImportedAccounts.js';
import { dirname, join } from 'node:path';
import { ExcelBatchService } from './services/excelBatch/service.js';
import type { ExcelBatchRequest } from '../shared/excelBatch.js';
import { defaultAutomationConfig } from '../shared/defaultConfig.js';
import {
  buildMetaRateLimitRetryLog,
  buildMetaRateLimitWaitLog,
  buildMetaUsageLog,
  createMetaUsageDisplayFilter
} from '../shared/executionLogs.js';
import { resolveSourceIdForAccount, resolveSourceNameForAccount } from '../shared/sourceMapping.js';
import type {
  AutomationConfig,
  AuthorizationMode,
  AdAccountOption,
  BusinessPortfolio,
  ExecutionLogEntry,
  ExternalGraphApiStatus,
  FacebookAppStatus,
  FacebookAuthorizationState,
  FacebookPageAsset,
  FacebookPageDetails,
  FacebookOAuthRefreshRequest,
  FacebookOAuthRequest,
  FacebookOAuthResult,
  FacebookServerOAuthCallbackPayload,
  FacebookServerOAuthLinkRequest,
  FacebookServerOAuthLinkResult,
  FacebookServerOAuthRefreshRequest,
  FacebookServerOAuthRequest,
  LocalStartupConfig,
  ProxyConfig,
  RuleTemplate,
  SourceObjectOption,
  SourceType,
  TaskResult,
  UserActionLogRequest
} from '../shared/types.js';
import { createTaskPreview } from './domain/taskPlanner.js';
import { isBlockingValidationError } from '../shared/directCreateAd.js';
import { loadConfigProfiles, saveConfigProfile } from './services/configProfiles.js';
import {
  appendExecutionResultsJsonl,
  resolveExecutionResultArchiveRoot
} from './services/executionResultArchive.js';
import { writeResultsXlsx } from './services/exporter.js';
import { ensureLocalStartupConfig, loadLocalStartupConfig, saveLocalStartupConfig } from './services/localStartupConfig.js';
import { executeMetaApiTasks } from './services/metaApiExecutor.js';
import { runMetaPreflight } from './services/metaPreflight.js';
import type { MetaRateLimitWaitEvent } from './services/metaRateLimiter.js';
import { createMetaRateLimiter } from './services/metaRateLimiter.js';
import { createMetaAwareTaskPreview } from './services/previewService.js';
import { testProxyLatency } from './services/proxyLatency.js';
import { loadSavedRuleTemplates, saveRuleTemplate } from './services/ruleTemplateStore.js';

import { parseCustomMetaApiRequestPayload } from './customMetaApiRequestValidation.js';
import type { IpcSecurityContext } from './electronSecurity.js';
import { assertTrustedIpcEvent } from './electronSecurity.js';
import { logUserAction, persistExecutionLog, withIpcErrorLogging } from './ipcLogging.js';
import {
  createExternalGraphApiServer,
  type ExternalGraphApiServer
} from './services/externalGraphApiServer.js';
import { loadFacebookAppCredentials } from './services/facebookAppCredentials.js';
import { toFacebookAuthorizationState } from './services/facebookAuthorizationStore.js';
import type { FacebookServerOAuthLoopbackSession } from './services/facebookOAuth.js';
import {
  authorizeFacebookOAuth,
  authorizeFacebookServerOAuth,
  createFacebookServerOAuthLoopbackSession,
  refreshFacebookOAuth,
  refreshFacebookServerOAuth
} from './services/facebookOAuth.js';
import type { FileLogger } from './services/fileLogger.js';
import type { MetaApiDebugLogger } from './services/metaApiDebugLogger.js';
import { MetaApiRuntime, type MetaApiRuntimeObservers } from './services/metaApiRuntime.js';

export function registerIpcHandlers(
  logger: FileLogger,
  metaApiDebugLogger: MetaApiDebugLogger,
  securityContext: IpcSecurityContext
): { close(): Promise<void> } {
  let activeExecution: ActiveExecutionControl | null = null;
  let activeMetaRateLimitWaitHandler: ((wait: MetaRateLimitWaitEvent) => void | Promise<void>) | undefined;
  let activeFacebookServerOAuthLoopback: FacebookServerOAuthLoopbackSession | null = null;
  let externalGraphApiServer: ExternalGraphApiServer | null = null;
  let externalGraphApiStatus: ExternalGraphApiStatus = {
    kind: 'disabled',
    port: null,
    error: ''
  };
  let profileOperations = 0;
  const authorizationContext = new AsyncLocalStorage<string>();
  const handle = (channel: string, listener: IpcListener): void => {
    ipcMain.handle(channel, withIpcErrorLogging(logger, channel, async (event, ...args) => {
      assertTrustedIpcEvent(event, securityContext);
      const passive = ['automation:authorization-profiles-select', 'automation:authorization-profiles-load',
        'automation:log-user-action', 'automation:stop-execution', 'automation:external-graph-api-status'].includes(channel);
      if (!passive) profileOperations++;
      try {
        const startsLogin = ['automation:facebook-oauth', 'automation:facebook-server-oauth',
          'automation:facebook-server-oauth-link', 'automation:authorization-token-save'].includes(channel);
        const selectedId = (await (startsLogin ? authorizationProfiles.ensureLoginProfile() : authorizationProfiles.load())).selectedId;
        const isConfig = (value: any): value is AutomationConfig => value && typeof value === 'object' && 'createAdApi' in value;
        const hydrate = async (config: AutomationConfig) => {
          if (['automation:save-local-config', 'automation:save-config-profile', 'automation:authorization-token-save'].includes(channel)) return config;
          if (config.operationMode === 'create-ad' && config.excelImportId) {
            if (['automation:list-ad-accounts', 'automation:create-preview', 'automation:validate-execution', 'automation:execute',
              'automation:list-create-ad-api-assets', 'automation:upload-create-ad-material', 'automation:excel-writeback-current',
              'automation:get-ad-account-asset-summary', 'automation:get-ad-account-asset-summaries', 'automation:validate-create-ad-page-permissions'].includes(channel)) return config;
            if (config.createAdApi.targetAccountId) return accountRuntime(config, config.createAdApi.targetAccountId);
          }
          const runtime = await authorizationProfiles.runtime(config);
          if (config.excelImportId && channel !== 'automation:validate-execution') {
            excelBatch.assertScope(runtime, [...runtime.targetAccountIds, runtime.accountId, runtime.createAdApi.targetAccountId]);
          }
          return runtime;
        };
        for (let index = 0; index < args.length; index++) {
          const arg = args[index];
          if (isConfig(arg)) args[index] = await hydrate(arg);
          else if (isConfig(arg?.config)) {
            args[index] = { ...arg, config: await hydrate(arg.config) };
            if (!(arg.config.operationMode === 'create-ad' && arg.config.excelImportId))
              excelBatch.assertScope(args[index].config, arg.accountIds ?? (arg.accountId ? [arg.accountId] : []));
          }
        }
        const result = await authorizationContext.run(selectedId, () => listener(event, ...args));
        return startsLogin && channel !== 'automation:authorization-token-save' && result && typeof result === 'object'
          ? { ...result, authorizationProfileId: selectedId } : result;
      } finally { if (!passive) profileOperations--; }
    }));
  };
  const facebookAppSearchDirs = [
    process.cwd(),
    dirname(process.execPath),
    process.resourcesPath
  ];
  const softwareConfigDir = getSoftwareConfigDir();
  const authorizationProfiles = new AuthorizationProfiles(softwareConfigDir);
  const requireSelectedProfile = () => {
    const id = authorizationContext.getStore();
    if (!id) throw new Error('请先增加用户或完成授权');
    return id;
  };
  const persistSuccessfulFacebookAuthorization = async (_dir: string, result: FacebookOAuthResult, mode: AuthorizationMode) => {
    const state = toFacebookAuthorizationState(result);
    if (result.success && !state) throw new Error('授权返回信息不完整，未保存用户，请重新授权');
    if (state) await authorizationProfiles.save(requireSelectedProfile(), state, mode);
  };
  handle('automation:authorization-profiles-load', () => authorizationProfiles.load());
  handle('automation:authorization-profiles-select', async (_event, id: string) => {
    if (profileOperations || activeExecution || activeFacebookServerOAuthLoopback) throw new Error('授权、查询、上传或执行期间不能切换操作号');
    profileOperations++;
    try { return await authorizationProfiles.select(id); }
    finally { profileOperations--; }
  });
  handle('automation:authorization-profiles-add', (_event, payload: { bmId: string; displayName: string }) => {
    if (profileOperations > 1 || activeExecution || activeFacebookServerOAuthLoopback) throw new Error('请等待授权、查询或执行完成再增加用户');
    return authorizationProfiles.add(payload.bmId, payload.displayName);
  });
  handle('automation:authorization-profiles-remove', async (_event, id: string) => {
    if (profileOperations > 1 || activeExecution || activeFacebookServerOAuthLoopback) throw new Error('授权、查询或执行期间不能移除用户');
    return authorizationProfiles.remove(id);
  });
  const executionResultArchiveRoot = resolveExecutionResultArchiveRoot({
    packaged: app.isPackaged,
    execPath: process.execPath,
    cwd: process.cwd()
  });
  const localConfigSearchDirs = uniqueStrings([
    softwareConfigDir,
    process.cwd(),
    dirname(process.execPath),
    app.getPath('userData')
  ]);
  const sharedMetaRateLimiter = createMetaRateLimiter({
    onWait: (wait) => activeMetaRateLimitWaitHandler?.(wait)
  });
  const metaApiRuntime = new MetaApiRuntime({ rateLimiter: sharedMetaRateLimiter });
  const excelBatch = new ExcelBatchService(join(app.getPath('userData'), 'excel-batches'));
  const accountRuntime = (config: AutomationConfig, id: string) => config.operationMode === 'create-ad' && config.excelImportId
    ? excelBatch.accountRuntime(config, id, authorizationProfiles) : authorizationProfiles.runtime(config);
  const batchRuntime = async (config: AutomationConfig) => {
    if (config.operationMode !== 'create-ad' || !config.excelImportId) return config;
    const ids = config.targetAccountIds.length ? config.targetAccountIds : [config.createAdApi.targetAccountId];
    const configs: AutomationConfig[] = [];
    for (const id of ids.filter(Boolean)) configs.push(await accountRuntime(config, id));
    const first = configs[0];
    return first ? { ...config, accessToken: first.accessToken, accessTokenExpiresAt: first.accessTokenExpiresAt } : config;
  };
  const metaObservers = (
    event: Electron.IpcMainInvokeEvent,
    overrides: MetaApiRuntimeObservers = {}
  ): MetaApiRuntimeObservers => ({
      ...overrides,
      onDebugEntry: async (entry) => {
        metaApiDebugLogger.write(entry);
        event.sender.send('automation:meta-api-debug', entry);
        await overrides.onDebugEntry?.(entry);
      }
    });
  const externalObservers: MetaApiRuntimeObservers = {
      onDebugEntry: (entry) => {
        const externalEntry = { ...entry, source: 'external' as const };
        metaApiDebugLogger.write(externalEntry);
        securityContext.getMainWindow()?.webContents.send('automation:meta-api-debug', externalEntry);
      }
    };
  const runMetaQuery = <T>(
    event: Electron.IpcMainInvokeEvent,
    action: () => Promise<T>,
    overrides: MetaApiRuntimeObservers = {}
  ) => metaApiRuntime.run('query', metaObservers(event, overrides), action);
  handle('automation:authorization-token-save', async (event, config: AutomationConfig) => {
    if (config.authorizationProfileId && config.authorizationProfileId !== requireSelectedProfile()) throw new Error('操作号已切换');
    if (!config.accessToken.trim()) return authorizationProfiles.clear(requireSelectedProfile());
    const identity = await runMetaQuery(event, () => metaApiRuntime.debug.sendCustomRequest({ method: 'GET', url: '/me?fields=id,name' }, config));
    const identityRecord = identity as Record<string, unknown>;
    if (typeof identityRecord.id !== 'string' || typeof identityRecord.name !== 'string') throw new Error('无法核验 Token 所属用户');
    return authorizationProfiles.save(requireSelectedProfile(), { accessToken: config.accessToken.trim(),
      accessTokenExpiresAt: '', facebookUserId: identityRecord.id, facebookUserName: identityRecord.name }, 'access-token');
  });
  handle('automation:create-preview', async (event, config: AutomationConfig) => {
    const runtimeConfig = normalizeRuntimeConfig(await batchRuntime(config));
    return runMetaQuery(event, () => createMetaAwareTaskPreview(runtimeConfig, metaApiRuntime.assets));
  });
  handle('automation:validate-execution', async (_event, config: AutomationConfig) => {
    if (config.operationMode === 'create-ad' && config.excelImportId) {
      try { return createTaskPreview(normalizeRuntimeConfig(await batchRuntime(config))).validationErrors; }
      catch (error) { return [{ field: 'excelImportId', message: readUnknownErrorMessage(error) }]; }
    }
    try { excelBatch.assertScope(config, [...config.targetAccountIds, config.accountId]); }
    catch (error) { return [{ field: 'excelImportId', message: error instanceof Error ? error.message : String(error) }]; }
    return createTaskPreview(normalizeRuntimeConfig(config)).validationErrors;
  });
  handle('automation:validate-create-ad-page-permissions', async (event, config: AutomationConfig) => {
    return runMetaQuery(event, async () => {
      const issues: import('../shared/types.js').CreateAdPagePermissionIssue[] = [];
      for (const id of config.targetAccountIds) issues.push(...await metaApiRuntime.assets.validateCreateAdPagePermissions(await accountRuntime(config, id)));
      return issues;
    });
  });

  handle('automation:excel-import', async () => {
    if (profileOperations > 1 || activeExecution || activeFacebookServerOAuthLoopback) throw new Error('请等待当前操作完成再导入');
    const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Excel', extensions: ['xlsx'] }] });
    if (result.canceled || !result.filePaths[0]) return null;
    const session = await excelBatch.import(result.filePaths[0]);
    await authorizationProfiles.reconcile(session);
    return session;
  });
  handle('automation:excel-query-import', async (event, request: { importId: string; settings: AutomationConfig }) => {
    const config = normalizeRuntimeConfig(request.settings);
    return runMetaQuery(event, () => queryImportedAccounts(excelBatch.accountRows(request.importId), config, authorizationProfiles, metaApiRuntime.assets));
  });
  handle('automation:excel-user-pages', async (event, request: { importId: string; userName: string; settings: AutomationConfig }) => {
    if (!excelBatch.accountRows(request.importId).some(row => row.userName === request.userName)) throw new Error('Excel 用户不存在，请重新导入');
    const config = await authorizationProfiles.forUser(normalizeRuntimeConfig(request.settings), request.userName);
    return runMetaQuery(event, () => metaApiRuntime.assets.listPages(config));
  });
  handle('automation:excel-preview', async (event, request: ExcelBatchRequest) => {
    for (const selection of request.selections) {
      selection.config = await accountRuntime({ ...selection.config, excelImportId: request.importId }, selection.config.createAdApi.targetAccountId);
    }
    return runMetaQuery(event, () => excelBatch.preview(request, metaApiRuntime));
  });
  handle('automation:excel-execute', async (event, planId: string) => {
    if (activeExecution) throw new Error('已有任务正在执行');
    const control: ActiveExecutionControl = {
      stopRequested: false, stopLogSent: false, logs: [],
      sendLog: log => { persistExecutionLog(logger, log); event.sender.send('automation:execution-log', log); }
    };
    activeExecution = control;
    try {
      activeMetaRateLimitWaitHandler = wait => control.sendLog(buildMetaRateLimitWaitLog(wait));
      return await metaApiRuntime.run('execution', metaObservers(event), () => excelBatch.execute(planId, metaApiRuntime, () => control.stopRequested, control.sendLog, config => accountRuntime(config, config.createAdApi.targetAccountId)));
    } finally {
      if (activeExecution === control) activeExecution = null;
      activeMetaRateLimitWaitHandler = undefined;
    }
  });
  handle('automation:excel-writeback-current', async (_event, payload: { results: TaskResult[]; config: AutomationConfig }) =>
    excelBatch.writebackCurrentExecution(payload.results, payload.config));
  handle('automation:excel-writeback', async (_event, payload: { batchId: string; saveAs: boolean }) => {
    if (activeExecution) throw new Error('请等待当前任务结束');
    let outputPath: string | undefined;
    if (payload.saveAs) {
      const result = await dialog.showSaveDialog({ defaultPath: `广告结果-${payload.batchId}.xlsx`, filters: [{ name: 'Excel', extensions: ['xlsx'] }] });
      if (result.canceled || !result.filePath) return { filePath: '', error: '' };
      outputPath = result.filePath;
    }
    return excelBatch.retryWriteback(payload.batchId, outputPath);
  });

  handle('automation:load-local-config', () => {
    return ensureLocalStartupConfig(
      softwareConfigDir,
      localConfigSearchDirs,
      defaultLocalStartupConfig()
    ).then(({ externalGraphApi: _externalGraphApi, ...rendererConfig }) => rendererConfig);
  });
  handle('automation:copy-source-pages', async (event, payload: { config: AutomationConfig; sourceId: string }) => {
    const config = normalizeRuntimeConfig(payload.config);
    if (config.operationMode !== 'copy') throw new Error('仅支持 Meta API 复制主页查询');
    if (!/^\d+$/.test(payload.sourceId)) throw new Error('源对象 ID 无效');
    return runMetaQuery(event, () => metaApiRuntime.assets.getCopySourcePages(payload.sourceId, config));
  });

  handle('automation:log-user-action', (_event, request: UserActionLogRequest) => {
    logUserAction(logger, request.action, request.details);
  });

  handle('automation:save-local-config', async (_event, config: AutomationConfig) => {
    const existingLocalConfig = await loadLocalStartupConfig([softwareConfigDir]);
    const nextLocalConfig: LocalStartupConfig = {
      ...existingLocalConfig,
      ...config
    };
    if (existingLocalConfig.metaApp) {
      nextLocalConfig.metaApp = existingLocalConfig.metaApp;
    }
    await saveLocalStartupConfig(softwareConfigDir, nextLocalConfig);
    logger.info('本地配置保存完成', buildAutomationConfigLogDetails(config));
  });

  handle('automation:load-config-profiles', () => {
    return loadConfigProfiles(process.cwd());
  });

  handle('automation:save-config-profile', (_event, config: AutomationConfig) => {
    return saveConfigProfile(process.cwd(), normalizeRuntimeConfig(config));
  });

  handle('automation:load-rule-templates', () => {
    return loadSavedRuleTemplates(process.cwd());
  });

  handle('automation:save-rule-template', (_event, template: RuleTemplate) => {
    return saveRuleTemplate(process.cwd(), template);
  });

  handle('automation:execute', async (event, config: AutomationConfig, warningsConfirmed = false) => {
    if (activeExecution) throw new Error('已有任务正在执行');
    const runtimeConfig = normalizeRuntimeConfig(await batchRuntime(config));
    const basePreview = createTaskPreview(runtimeConfig);
    const blockingErrors = basePreview.validationErrors.filter(isBlockingValidationError);
    const warnings = basePreview.validationErrors.filter(error => !isBlockingValidationError(error));
    if (blockingErrors.length > 0 || warnings.length > 0 && !warningsConfirmed) {
      return {
        logs: [],
        results: [],
        summary: buildEmptyExecutionSummary(),
        validationErrors: blockingErrors.length > 0 ? basePreview.validationErrors : warnings,
        warningConfirmationRequired: blockingErrors.length === 0 && warnings.length > 0
      };
    }
    if (runtimeConfig.operationMode === 'create-ad') {
      const pagePermissionIssues = await runMetaQuery(event, async () => {
        const issues: import('../shared/types.js').CreateAdPagePermissionIssue[] = [];
        for (const id of runtimeConfig.targetAccountIds) issues.push(...await metaApiRuntime.assets.validateCreateAdPagePermissions(await accountRuntime(runtimeConfig, id)));
        return issues;
      });
      if (pagePermissionIssues.length > 0) {
        return {
          logs: [], results: [], summary: buildEmptyExecutionSummary(),
          validationErrors: pagePermissionIssues.map((issue) => ({ field: 'createAdApi' as const, message: issue.message }))
        };
      }
    }
    const controlLogs: ExecutionLogEntry[] = [];
    const sendExecutionLog = (log: ExecutionLogEntry) => {
      persistExecutionLog(logger, log);
      event.sender.send('automation:execution-log', log);
    };
    const executionControl: ActiveExecutionControl = {
      stopRequested: false,
      stopLogSent: false,
      logs: controlLogs,
      sendLog: sendExecutionLog
    };
    activeExecution = executionControl;
    try {

      const executeMetaApiAutomation = async () => {
        const metaSignalLogs: ExecutionLogEntry[] = [];
        let usageLogIndex = 0;
        let retryLogIndex = 0;
        const shouldDisplayMetaUsage = createMetaUsageDisplayFilter();
        const observers: MetaApiRuntimeObservers = {
          onUsage: (usage) => {
            const usageLogInput = {
              id: `meta-api-usage-${++usageLogIndex}`,
              ...usage
            };
            const log = buildMetaUsageLog(usageLogInput);
            if (shouldDisplayMetaUsage(usageLogInput)) {
              metaSignalLogs.push(log);
              sendExecutionLog(log);
            }
          },
          onRateLimitRetry: (retry) => {
            const log = buildMetaRateLimitRetryLog({
              id: `meta-rate-limit-retry-${++retryLogIndex}`,
              ...retry
            });
            metaSignalLogs.push(log);
            sendExecutionLog(log);
          }
        };
        activeMetaRateLimitWaitHandler = (wait) => {
          const log = buildMetaRateLimitWaitLog(wait);
          metaSignalLogs.push(log);
          sendExecutionLog(log);
        };
        const report = await (async () => {
          try {
            return await metaApiRuntime.run('execution', metaObservers(event, observers), () =>
              executeMetaApiTasks(runtimeConfig, {
                prepareCopy: metaApiRuntime.copy.prepareCopy.bind(metaApiRuntime.copy),
                copyObject: metaApiRuntime.copy.copyObject.bind(metaApiRuntime.copy),
                updateCopiedObject: metaApiRuntime.copy.updateCopiedObject.bind(metaApiRuntime.copy),
                completeLayeredCopy: metaApiRuntime.copy.completeLayeredCopy.bind(metaApiRuntime.copy),
                applyRule: metaApiRuntime.rules.applyRule.bind(metaApiRuntime.rules),
                executeCreateAdApi: async (task, config, options) => metaApiRuntime.createAd.execute(task, await accountRuntime(config, task.accountId), options),
                probeSource: metaApiRuntime.assets.probeSource.bind(metaApiRuntime.assets)
              }, {
                onLog: sendExecutionLog,
                shouldStop: () => executionControl.stopRequested
              })
            );
          } finally {
            activeMetaRateLimitWaitHandler = undefined;
          }
        })();

        return {
          ...report,
          logs: mergeExecutionLogs(mergeExecutionLogs(report.logs, metaSignalLogs), controlLogs)
        };
      };
      const report = await executeMetaApiAutomation();
      await archiveExecutionResults(logger, executionResultArchiveRoot, report.results);
      return report;
    } finally {
      if (activeExecution === executionControl) {
        activeExecution = null;
      }
    }
  });

  handle('automation:stop-execution', () => {
    return requestSafeStop(activeExecution);
  });

  handle('automation:preflight', async (event, config: AutomationConfig) => {
    const runtimeConfig = normalizeRuntimeConfig(config);

    return runMetaQuery(event, () => runMetaPreflight(runtimeConfig, metaApiRuntime.assets));
  });

  handle('automation:list-ad-accounts', async (event, config: AutomationConfig) => {
    const startedAt = Date.now();
    const runtimeConfig = normalizeRuntimeConfig(config);
    logger.info('Meta API 广告账户查询开始', {
      ...buildAutomationConfigLogDetails(runtimeConfig),
      authorizationMode: runtimeConfig.authorizationMode,

    });
    try {
      if (config.operationMode === 'create-ad' && config.excelImportId) {
        return runMetaQuery(event, async () => {
          const accounts: AdAccountOption[] = [];
          const rows = excelBatch.accountRows(config.excelImportId).filter(row => !row.issue);
          const users = [...new Set(rows.map(row => row.userName))];
          // Resolve every user's authorization before making requests.
          const configs: AutomationConfig[] = [];
          for (const user of users) configs.push(await authorizationProfiles.forUser(config, user));
          for (const [index, userConfig] of configs.entries()) {
            const allowed = new Set(rows.filter(row => row.userName === users[index]).map(row => row.accountId.replace(/^act_/, '')));
            accounts.push(...(await metaApiRuntime.assets.listAdAccounts(userConfig)).filter(account => allowed.has(account.id.replace(/^act_/, ''))));
          }
          return accounts;
        });
      }
      const allowed = excelBatch.allowedAccounts(runtimeConfig);
      const accounts = (await runMetaQuery(event, () => metaApiRuntime.assets.listAdAccounts(runtimeConfig)))
        .filter(account => allowed.has(account.id.replace(/^act_/, '')));
      const activeCount = accounts.filter((account) => account.account_status === undefined || account.account_status === 1).length;
      logger.info('Meta API 广告账户查询结束', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        elapsedMs: Date.now() - startedAt,
        returnedCount: accounts.length,
        activeCount,
        accounts: buildAdAccountLogItems(accounts)
      });
      return accounts;
    } catch (error) {
      logger.warning('Meta API 广告账户查询失败', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        elapsedMs: Date.now() - startedAt,
        error: readUnknownErrorMessage(error)
      });
      throw error;
    }
  });

  handle('automation:external-graph-api-status', () => externalGraphApiStatus);

  handle(
    'automation:get-ad-account-asset-summary',
    async (event, payload: { config: AutomationConfig; accountId: string }) => {
      const startedAt = Date.now();
      const runtimeConfig = { ...normalizeRuntimeConfig(await accountRuntime(payload.config, payload.accountId)), accountId: payload.accountId };
      logger.info('Meta API 广告账户资产概览查询开始', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        accountId: payload.accountId
      });
      try {
        const summary = await metaApiRuntime.run(
          'asset-summary',
          metaObservers(event),
          () => metaApiRuntime.assets.getAdAccountAssetSummary(payload.accountId, runtimeConfig)
        );
        logger.info('Meta API 广告账户资产概览查询结束', {
          ...buildAutomationConfigLogDetails(runtimeConfig),
          accountId: payload.accountId,
          elapsedMs: Date.now() - startedAt,
          campaignCount: summary.campaignCount,
          adsetCount: summary.adsetCount,
          adCount: summary.adCount
        });
        return summary;
      } catch (error) {
        logger.warning('Meta API 广告账户资产概览查询失败', {
          ...buildAutomationConfigLogDetails(runtimeConfig),
          accountId: payload.accountId,
          elapsedMs: Date.now() - startedAt,
          error: readUnknownErrorMessage(error)
        });
        throw error;
      }
    }
  );

  handle(
    'automation:get-ad-account-asset-summaries',
    async (event, payload: { config: AutomationConfig; accountIds: string[]; requestId: string }) => {
      const accountIds = Array.from(new Set(payload.accountIds.map((id) => id.trim()).filter(Boolean)));
      if (accountIds.length === 0) throw new Error('请先选择要加载资产概览的广告账户');

      const summaries: AdAccountOption[] = [];
      return metaApiRuntime.run('asset-summary', metaObservers(event), async () => {
        for (const [index, accountId] of accountIds.entries()) {
          const current = index + 1;
          const runtimeConfig = { ...normalizeRuntimeConfig(await accountRuntime(payload.config, accountId)), accountId };
          const startedAt = Date.now();
          event.sender.send('automation:ad-account-asset-summary-progress', {
            requestId: payload.requestId, current, total: accountIds.length, accountId, phase: 'started'
          });
          logger.info('Meta API 广告账户资产概览查询开始', {
            ...buildAutomationConfigLogDetails(runtimeConfig), accountId, current, total: accountIds.length
          });
          try {
            const summary = await metaApiRuntime.assets.getAdAccountAssetSummary(accountId, runtimeConfig);
            summaries.push(summary);
            logger.info('Meta API 广告账户资产概览查询结束', {
              ...buildAutomationConfigLogDetails(runtimeConfig),
              accountId,
              current,
              total: accountIds.length,
              elapsedMs: Date.now() - startedAt,
              campaignCount: summary.campaignCount,
              adsetCount: summary.adsetCount,
              adCount: summary.adCount
            });
            event.sender.send('automation:ad-account-asset-summary-progress', {
              requestId: payload.requestId, current, total: accountIds.length, accountId, phase: 'completed', summary
            });
          } catch (error) {
            logger.warning('Meta API 广告账户资产概览批量查询已停止', {
              ...buildAutomationConfigLogDetails(runtimeConfig),
              accountId,
              completed: summaries.length,
              remaining: accountIds.length - current,
              elapsedMs: Date.now() - startedAt,
              error: readUnknownErrorMessage(error)
            });
            throw error;
          }
        }
        return summaries;
      });
    }
  );

  handle('automation:list-businesses', async (event, config: AutomationConfig) => {
    const runtimeConfig = normalizeRuntimeConfig(config);
    logger.info('Meta API Business 资产查询开始', {
      ...buildAutomationConfigLogDetails(runtimeConfig),
      authorizationMode: runtimeConfig.authorizationMode
    });
    try {
      const businesses = await runMetaQuery(event, () => metaApiRuntime.assets.listBusinesses(runtimeConfig));
      const adAccountCount = businesses.reduce((total, business) => total + business.adAccounts.length, 0);
      logger.info('Meta API Business 资产查询结束', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        returnedCount: businesses.length,
        adAccountCount,
        businesses: buildBusinessLogItems(businesses)
      });
      return businesses;
    } catch (error) {
      logger.warning('Meta API Business 资产查询失败', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        error: readUnknownErrorMessage(error)
      });
      throw error;
    }
  });

  handle('automation:list-permissions', async (event, config: AutomationConfig) => {
    const runtimeConfig = normalizeRuntimeConfig(config);
    logger.info('Meta API 当前权限查询开始', {
      ...buildAutomationConfigLogDetails(runtimeConfig),
      authorizationMode: runtimeConfig.authorizationMode
    });
    try {
      const permissions = await runMetaQuery(event, () => metaApiRuntime.assets.listPermissions(runtimeConfig));
      logger.info('Meta API 当前权限查询结束', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        returnedCount: permissions.length,
        permissions
      });
      return permissions;
    } catch (error) {
      logger.warning('Meta API 当前权限查询失败', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        error: readUnknownErrorMessage(error)
      });
      throw error;
    }
  });

  handle('automation:send-custom-meta-api-request', async (
    event,
    payload: unknown
  ) => {
    const { config, request } = parseCustomMetaApiRequestPayload(payload);
    const runtimeConfig = normalizeRuntimeConfig(config);
    if (!runtimeConfig.accessToken.trim()) throw new Error('请先完成 Facebook 网页授权');
    logger.info('Meta API 自定义调试请求开始', {
      ...buildAutomationConfigLogDetails(runtimeConfig),
      method: request.method
    });
    try {
      const response = await metaApiRuntime.run(
        'debug',
        metaObservers(event),
        () => metaApiRuntime.debug.sendCustomRequest(request, runtimeConfig)
      );
      logger.info('Meta API 自定义调试请求结束', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        method: request.method
      });
      return response;
    } catch (error) {
      logger.warning('Meta API 自定义调试请求失败', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        method: request.method,
        error: readUnknownErrorMessage(error)
      });
      throw error;
    }
  });

  handle('automation:list-pages', async (event, config: AutomationConfig) => {
    const runtimeConfig = normalizeRuntimeConfig(config);
    logger.info('Meta API Page 查询开始', {
      ...buildAutomationConfigLogDetails(runtimeConfig),
      authorizationMode: runtimeConfig.authorizationMode
    });
    try {
      const pages = await runMetaQuery(event, () => metaApiRuntime.assets.listPages(runtimeConfig));
      logger.info('Meta API Page 查询结束', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        returnedCount: pages.length,
        pages: buildPageLogItems(pages)
      });
      return pages;
    } catch (error) {
      logger.warning('Meta API Page 查询失败', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        error: readUnknownErrorMessage(error)
      });
      throw error;
    }
  });

  handle('automation:get-page-details', async (
    event,
    payload: { config: AutomationConfig; pageId: string }
  ) => {
    const runtimeConfig = normalizeRuntimeConfig(payload.config);
    logger.info('Meta API Page 资料查询开始', {
      ...buildAutomationConfigLogDetails(runtimeConfig),
      authorizationMode: runtimeConfig.authorizationMode,
      pageId: payload.pageId
    });
    try {
      const details = await runMetaQuery(
        event,
        () => metaApiRuntime.assets.getPageDetails(runtimeConfig, payload.pageId)
      );
      logger.info('Meta API Page 资料查询结束', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        pageDetails: buildPageDetailsLogItem(details)
      });
      return details;
    } catch (error) {
      logger.warning('Meta API Page 资料查询失败', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        pageId: payload.pageId,
        error: readUnknownErrorMessage(error)
      });
      throw error;
    }
  });

  handle('automation:test-proxy', async (_event, proxy: ProxyConfig) => {
    return testProxyLatency(proxy);
  });

  handle(
    'automation:list-source-objects',
    async (event, payload: { config: AutomationConfig; accountId: string; sourceType: SourceType }) => {
      const runtimeConfig = {
        ...normalizeRuntimeConfig(payload.config),
        accountId: payload.accountId
      };
      logger.info('Meta API 源对象查询开始', {
        ...buildAutomationConfigLogDetails(runtimeConfig),
        authorizationMode: runtimeConfig.authorizationMode,
        accountId: payload.accountId,
        sourceType: payload.sourceType
      });
      try {
        const sourceObjects = await runMetaQuery(event, () => metaApiRuntime.assets.listSourceObjects(
          payload.accountId,
          payload.sourceType,
          runtimeConfig
        ));
        logger.info('Meta API 源对象查询结束', {
          ...buildAutomationConfigLogDetails(runtimeConfig),
          accountId: payload.accountId,
          sourceType: payload.sourceType,
          returnedCount: sourceObjects.length,
          sourceObjects: buildSourceObjectLogItems(sourceObjects)
        });
        return sourceObjects;
      } catch (error) {
        logger.warning('Meta API 源对象查询失败', {
          ...buildAutomationConfigLogDetails(runtimeConfig),
          accountId: payload.accountId,
          sourceType: payload.sourceType,
          error: readUnknownErrorMessage(error)
        });
        throw error;
      }
    }
  );

  handle('automation:list-create-ad-api-assets', async (event, config: AutomationConfig) => {
    const runtimeConfig = normalizeRuntimeConfig(await accountRuntime(config, config.createAdApi.targetAccountId));
    return runMetaQuery(event, async () => {
      const account = await metaApiRuntime.createAd.readAccount(runtimeConfig.createAdApi.targetAccountId, runtimeConfig);
      const pages = await metaApiRuntime.assets.listPages(runtimeConfig);
      const pixels = await metaApiRuntime.createAd.listPixels(
        runtimeConfig.createAdApi.targetAccountId, runtimeConfig
      );
      const targetMaterials = await metaApiRuntime.createAd.listMaterials(
        runtimeConfig.createAdApi.targetAccountId, runtimeConfig, false
      );
      return { account, pages, pixels, targetMaterials };
    });
  });
  handle('automation:account-materials', async (event, request: { accountId: string; settings: AutomationConfig }) => {
    const config = normalizeRuntimeConfig(await accountRuntime(request.settings, request.accountId));
    return runMetaQuery(event, () => metaApiRuntime.createAd.listMaterials(request.accountId, config, false, true));
  });

  handle('automation:upload-create-ad-material', async (event, config: AutomationConfig) => {
    await batchRuntime(config);
    const runtimeConfig = normalizeRuntimeConfig(config);
    const accountId = runtimeConfig.createAdApi.targetAccountId.trim();
    if (!accountId) throw new Error('请先选择目标广告账户');
    const result = await dialog.showOpenDialog({
      title: '选择广告素材',
      properties: ['openFile'],
      filters: [{ name: '广告素材', extensions: ['jpg', 'jpeg', 'png', 'mp4', 'mov', 'avi', 'm4v'] }]
    });
    if (result.canceled || !result.filePaths[0]) return null;
    return runMetaQuery(event, async () => {
      const results: Array<{ accountId: string; asset?: import('../shared/types.js').CreateAdApiMaterialAsset; error?: string }> = [];
      const ids = runtimeConfig.targetAccountIds.length ? runtimeConfig.targetAccountIds : [accountId];
      for (const id of [...new Set(ids)]) {
        try {
          const asset = await metaApiRuntime.createAd.uploadMaterial(id, result.filePaths[0]!, await accountRuntime(runtimeConfig, id));
          results.push({ accountId: id, asset });
        } catch (error) {
          results.push({ accountId: id, error: readUnknownErrorMessage(error) });
          break;
        }
      }
      return results;
    });
  });

  handle('automation:search-create-ad-interests', async (event, payload: { config: AutomationConfig; query: string }) => {
    const config = normalizeRuntimeConfig(payload.config);

    return runMetaQuery(event, () => metaApiRuntime.createAd.searchInterests(payload.query, config));
  });

  handle('automation:open-create-ad-material-library', async (_event, accountId: string) => {
    const normalized = String(accountId ?? '').trim().replace(/^act_/, '');
    if (!/^\d+$/.test(normalized)) {
      throw new Error('目标广告账户 ID 无效');
    }
    await shell.openExternal(
      `https://business.facebook.com/adsmanager/manage/adaccount/assets?act=${normalized}`
    );
  });


  handle(
    'automation:export-results',
    async (_event, payload: { format: 'xlsx'; results: TaskResult[] }) => {
      const result = await dialog.showSaveDialog({
        title: '导出执行结果',
        defaultPath: 'fb-ads-results.xlsx',
        filters: [{ name: 'XLSX', extensions: ['xlsx'] }]
      });

      if (result.canceled || !result.filePath) {
        return { canceled: true, filePath: '' };
      }

      await writeResultsXlsx(result.filePath, payload.results);

      return { canceled: false, filePath: result.filePath };
    }
  );

  handle('automation:facebook-oauth', async (_event, request: FacebookOAuthRequest) => {

    requireSelectedProfile();    const credentials = await loadFacebookAppCredentials(facebookAppSearchDirs);
    if (!credentials) {
      logger.warning('Facebook OAuth 授权结束', {
        authorizationMode: 'facebook-device',
        apiVersion: request.apiVersion,
        status: 'disconnected',
        success: false,
        error: '软件未配置 Meta App'
      });
      return { success: false, status: 'disconnected', error: '软件未配置 Meta App' };
    }

    logger.info('Facebook OAuth 授权开始', {
      authorizationMode: 'facebook-device',
      appId: credentials.appId,
      apiVersion: request.apiVersion
    });
    const result = await authorizeFacebookOAuth(request, credentials, { logger });
    await persistSuccessfulFacebookAuthorization(softwareConfigDir, result, 'facebook-device');
    logger.info('Facebook OAuth 授权结束', {
      authorizationMode: 'facebook-device',
      appId: credentials.appId,
      status: result.status,
      success: result.success,
      facebookUserId: result.facebookUserId ?? '',
      facebookUserName: result.facebookUserName ?? '',
      missingScopes: result.missingScopes ?? [],
      expiresAt: result.expiresAt ?? null,
      error: result.error ?? ''
    });
    return result;
  });

  handle('automation:facebook-authorization-load', async () => {
    return (await authorizationProfiles.load()).selected;
  });

  handle('automation:facebook-server-oauth', async (_event, request: FacebookServerOAuthRequest) => {

    requireSelectedProfile();    const credentials = await loadFacebookAppCredentials(facebookAppSearchDirs);
    if (!credentials) {
      return { success: false, status: 'disconnected', error: '软件未配置 Meta App' };
    }
    logger.info('Facebook Cloudflare Worker OAuth 授权开始', {
      authorizationMode: 'facebook-server',
      serverConfigured: Boolean(request.serverUrl.trim()),
      apiVersion: request.apiVersion
    });
    const result = await authorizeFacebookServerOAuth(request, credentials, { logger });
    await persistSuccessfulFacebookAuthorization(softwareConfigDir, result, 'facebook-server');
    logger.info('Facebook Cloudflare Worker OAuth 授权结束', {
      authorizationMode: 'facebook-server',
      serverConfigured: Boolean(request.serverUrl.trim()),
      status: result.status,
      success: result.success,
      facebookUserId: result.facebookUserId ?? '',
      facebookUserName: result.facebookUserName ?? '',
      missingScopes: result.missingScopes ?? [],
      expiresAt: result.expiresAt ?? null,
      error: result.error ?? ''
    });
    return result;
  });

  handle('automation:facebook-server-oauth-link', async (event, request: FacebookServerOAuthLinkRequest): Promise<FacebookServerOAuthLinkResult> => {

    requireSelectedProfile();    logger.info('Facebook Cloudflare Worker OAuth 手动授权链接生成开始', {
      authorizationMode: 'facebook-server',
      serverConfigured: Boolean(request.serverUrl.trim()),
      apiVersion: request.apiVersion
    });

    activeFacebookServerOAuthLoopback?.close();
    activeFacebookServerOAuthLoopback = null;

    try {
      const boundProfileId = requireSelectedProfile();
      const credentials = await loadFacebookAppCredentials(facebookAppSearchDirs);
      if (!credentials) {
        throw new Error('软件未配置 Meta App');
      }
      const session = await createFacebookServerOAuthLoopbackSession(request, credentials);
      activeFacebookServerOAuthLoopback = session;
      void session.done.then(async (result) => {
        if (activeFacebookServerOAuthLoopback !== session) {
          return;
        }

        try {
          const state = toFacebookAuthorizationState(result);
          if (result.success && !state) throw new Error('授权返回信息不完整，未保存用户，请重新授权');
          if (state) await authorizationProfiles.save(boundProfileId, state, 'facebook-server');
        } catch (error) {
          result.success = false; result.status = 'disconnected'; result.error = readUnknownErrorMessage(error);
          delete result.accessToken;
        } finally { activeFacebookServerOAuthLoopback = null; }
        logger.info('Facebook Cloudflare Worker OAuth 浏览器回传结束', {
          authorizationMode: 'facebook-server',
          serverConfigured: Boolean(request.serverUrl.trim()),
          state: session.state,
          status: result.status,
          success: result.success,
          facebookUserId: result.facebookUserId ?? '',
          facebookUserName: result.facebookUserName ?? '',
          missingScopes: result.missingScopes ?? [],
          expiresAt: result.expiresAt ?? null,
          error: result.error ?? ''
        });
        const payload: FacebookServerOAuthCallbackPayload = {
          serverUrl: request.serverUrl.trim(),
          state: session.state,
          result
        };
        event.sender.send('automation:facebook-server-oauth-result', payload);
      });
      logger.info('Facebook Cloudflare Worker OAuth 手动授权链接已生成', {
        authorizationMode: 'facebook-server',
        serverConfigured: Boolean(request.serverUrl.trim()),
        state: session.state,
        desktopRedirectUri: session.desktopRedirectUri
      });
      return {
        success: true,
        authorizationUrl: session.authorizationUrl,
        desktopRedirectUri: session.desktopRedirectUri,
        state: session.state
      };
    } catch (error) {
      const message = readUnknownErrorMessage(error);
      logger.info('Facebook Cloudflare Worker OAuth 手动授权链接生成失败', {
        authorizationMode: 'facebook-server',
        serverConfigured: Boolean(request.serverUrl.trim()),
        error: message
      });
      return { success: false, error: message };
    }
  });

  handle('automation:facebook-app-status', async (): Promise<FacebookAppStatus> => {
    const credentials = await loadFacebookAppCredentials(facebookAppSearchDirs);
    if (!credentials) {
      return { configured: false, error: '软件未配置 Meta App' };
    }
    if (!credentials.clientToken) {
      return { configured: false, error: '软件未配置 Meta App Client Token' };
    }
    return { configured: true };
  });

  handle('automation:facebook-oauth-refresh', async (_event, request: FacebookOAuthRefreshRequest) => {

    requireSelectedProfile();    const credentials = await loadFacebookAppCredentials(facebookAppSearchDirs);
    if (!credentials) {
      logger.warning('Facebook OAuth 刷新结束', {
        authorizationMode: 'facebook-device',
        apiVersion: request.apiVersion,
        status: 'disconnected',
        success: false,
        error: '软件未配置 Meta App'
      });
      return { success: false, status: 'disconnected', error: '软件未配置 Meta App' };
    }

    logger.info('Facebook OAuth 刷新开始', {
      authorizationMode: 'facebook-device',
      appId: credentials.appId,
      apiVersion: request.apiVersion
    });
    const selected = (await authorizationProfiles.load()).selected!;
    const result = await refreshFacebookOAuth({ ...request, accessToken: selected.accessToken }, credentials);
    await persistSuccessfulFacebookAuthorization(softwareConfigDir, result, 'facebook-device');
    logger.info('Facebook OAuth 刷新结束', {
      authorizationMode: 'facebook-device',
      appId: credentials.appId,
      status: result.status,
      success: result.success,
      facebookUserId: result.facebookUserId ?? '',
      facebookUserName: result.facebookUserName ?? '',
      missingScopes: result.missingScopes ?? [],
      expiresAt: result.expiresAt ?? null,
      error: result.error ?? ''
    });
    return result;
  });

  handle('automation:facebook-server-oauth-refresh', async (_event, request: FacebookServerOAuthRefreshRequest) => {

    requireSelectedProfile();    const credentials = await loadFacebookAppCredentials(facebookAppSearchDirs);
    if (!credentials) {
      return { success: false, status: 'disconnected', error: '软件未配置 Meta App' };
    }
    logger.info('Facebook 网页 OAuth 本机刷新开始', {
      authorizationMode: 'facebook-server',
      apiVersion: request.apiVersion
    });
    const selected = (await authorizationProfiles.load()).selected!;
    const result = await refreshFacebookServerOAuth({ ...request, accessToken: selected.accessToken }, credentials);
    await persistSuccessfulFacebookAuthorization(softwareConfigDir, result, 'facebook-server');
    logger.info('Facebook 网页 OAuth 本机刷新结束', {
      authorizationMode: 'facebook-server',
      status: result.status,
      success: result.success,
      facebookUserId: result.facebookUserId ?? '',
      facebookUserName: result.facebookUserName ?? '',
      missingScopes: result.missingScopes ?? [],
      expiresAt: result.expiresAt ?? null,
      error: result.error ?? ''
    });
    return result;
  });

  handle('automation:facebook-authorization-clear', async () => {
    logger.info('本机 Facebook 授权清除开始');
    await authorizationProfiles.clear(requireSelectedProfile());
    logger.info('本机 Facebook 授权清除结束');
  });

  void loadLocalStartupConfig(localConfigSearchDirs).then((localConfig) => {
    externalGraphApiServer = createExternalGraphApiServer({
      config: localConfig.externalGraphApi,
      logger,
      execute: async (request) => {
        const latestConfig = await loadLocalStartupConfig(localConfigSearchDirs);
        const selected = (await authorizationProfiles.load()).selected;
        const runtimeConfig = await authorizationProfiles.runtime(normalizeRuntimeConfig({
          ...defaultAutomationConfig(),
          ...latestConfig,
          authorizationProfileId: selected?.id ?? '',
          proxy: {
            ...defaultAutomationConfig().proxy,
            ...latestConfig.proxy
          }
        }));
        if (!runtimeConfig.accessToken.trim()) {
          throw new Error('请先完成 Facebook 网页授权');
        }
        if (
          runtimeConfig.accessTokenExpiresAt &&
          Date.parse(runtimeConfig.accessTokenExpiresAt) <= Date.now()
        ) {
          throw new Error('Facebook Access Token 已过期，请重新授权');
        }
        try {
          return await metaApiRuntime.run(
            'debug',
            externalObservers,
            () => metaApiRuntime.debug.sendCustomRequest(request, runtimeConfig)
          );
        } catch (error) {
          throw new Error(redactExternalGraphApiError(
            readUnknownErrorMessage(error),
            [
              runtimeConfig.accessToken,
              runtimeConfig.proxy.username,
              runtimeConfig.proxy.password,
              latestConfig.externalGraphApi?.token ?? ''
            ]
          ));
        }
      },
      onStatus: (status) => {
        externalGraphApiStatus = status;
        securityContext.getMainWindow()?.webContents.send(
          'automation:external-graph-api-status',
          status
        );
      }
    });
    externalGraphApiStatus = externalGraphApiServer.status();
  }).catch((error) => {
    externalGraphApiStatus = {
      kind: 'error',
      port: null,
      error: readUnknownErrorMessage(error)
    };
    logger.warning('Graph API 调试接口初始化失败', {
      error: externalGraphApiStatus.error
    });
  });

  return {
    close: async () => {
      await externalGraphApiServer?.close();
    }
  };
}

type IpcListener = (event: IpcMainInvokeEvent, ...args: any[]) => unknown;

interface ActiveExecutionControl {
  stopRequested: boolean;
  stopLogSent: boolean;
  logs: ExecutionLogEntry[];
  sendLog(log: ExecutionLogEntry): void;
}

function requestSafeStop(control: ActiveExecutionControl | null): { stopped: boolean; alreadyRequested: boolean } {
  if (!control) {
    return { stopped: false, alreadyRequested: false };
  }

  const alreadyRequested = control.stopRequested;
  control.stopRequested = true;
  if (!control.stopLogSent) {
    control.stopLogSent = true;
    const log: ExecutionLogEntry = {
      id: 'execution-safe-stop-requested',
      timestamp: new Date().toISOString(),
      level: 'warning',
      message: '已收到安全停止请求，当前任务结束后停止'
    };
    control.logs.push(log);
    control.sendLog(log);
  }

  return { stopped: true, alreadyRequested };
}

function buildEmptyExecutionSummary(): {
  total: number;
  success: number;
  failed: number;
  skipped: number;
  partialSuccess: number;
  manualReview: number;
} {
  return { total: 0, success: 0, failed: 0, skipped: 0, partialSuccess: 0, manualReview: 0 };
}

function mergeExecutionLogs(logs: ExecutionLogEntry[], extraLogs: ExecutionLogEntry[]): ExecutionLogEntry[] {
  const byId = new Map<string, ExecutionLogEntry>();
  for (const log of [...logs, ...extraLogs]) {
    byId.set(log.id, log);
  }

  return Array.from(byId.values()).sort((left, right) => {
    const timestampDiff = new Date(left.timestamp).getTime() - new Date(right.timestamp).getTime();
    return timestampDiff || left.id.localeCompare(right.id);
  });
}

async function archiveExecutionResults(
  logger: FileLogger,
  archiveRoot: string,
  results: TaskResult[]
): Promise<void> {
  try {
    const filePath = await appendExecutionResultsJsonl(archiveRoot, results);
    logger.info('执行结果 JSONL 归档完成', {
      filePath,
      resultCount: results.length
    });
  } catch (error) {
    logger.warning('执行结果 JSONL 归档失败', {
      archiveRoot,
      resultCount: results.length,
      error: readUnknownErrorMessage(error)
    });
  }
}

function normalizeRuntimeConfig(config: AutomationConfig): AutomationConfig {
  const defaults = defaultAutomationConfig();
  const selectedAccountIds = Array.isArray(config.targetAccountIds)
    ? config.targetAccountIds.map((id) => id.trim()).filter(Boolean)
    : [];
  const targetAccountIds = selectedAccountIds.length > 0
    ? selectedAccountIds
    : [config.accountId].map((id) => id.trim()).filter(Boolean);
  const firstAccountId = targetAccountIds[0] ?? '';

  return {
    ...defaults,
    ...config,
    accountId: firstAccountId || config.accountId,
    targetAccountIds,
    sourceName: firstAccountId ? resolveSourceNameForAccount(config, firstAccountId, targetAccountIds) : config.sourceName,
    sourceId: firstAccountId ? resolveSourceIdForAccount(config, firstAccountId, targetAccountIds) : config.sourceId,
    sourceNamesByAccount: config.sourceNamesByAccount ?? {},
    sourceIdsByAccount: config.sourceIdsByAccount ?? {},

    executionMode: 'live',
    deepCopy: false
  };
}

function buildAutomationConfigLogDetails(config: AutomationConfig): Record<string, unknown> {
  const targetAccountIds = Array.isArray(config.targetAccountIds) ? config.targetAccountIds : [];
  return {
    authorizationMode: config.authorizationMode,
    operationMode: config.operationMode,
    apiVersion: config.apiVersion,
    accountId: config.accountId,
    targetAccountIds,
    targetAccountCount: targetAccountIds.length,
    sourceType: config.sourceType,
    sourceId: config.sourceId,
    copyCount: config.copyCount,
    budgetLevel: config.budgetLevel,
    createAdObjective: config.createAdObjective,
    createAdConversionLocation: config.createAdConversionLocation,
    createAdPerformanceGoal: config.createAdPerformanceGoal,
    initialStatus: config.initialStatus,
    copyInteractionMode: config.copyInteractionMode,

    enableRequiredCreativeEnhancements: config.enableRequiredCreativeEnhancements,
    enableAdvancedCreativeEnhancements: config.enableAdvancedCreativeEnhancements,
    serverOAuthConfigured: Boolean(config.facebookOAuthWorkerUrl?.trim()),
    hasAccessToken: Boolean(config.accessToken?.trim())
  };
}

function buildAdAccountLogItems(accounts: AdAccountOption[]): Array<Record<string, unknown>> {
  return accounts.map((account) => ({
    id: account.id,
    name: account.name,
    accountStatus: account.account_status ?? null,
    campaignCount: account.campaignCount ?? null,
    adsetCount: account.adsetCount ?? null,
    adCount: account.adCount ?? null
  }));
}

function buildBusinessLogItems(businesses: BusinessPortfolio[]): Array<Record<string, unknown>> {
  return businesses.map((business) => ({
    id: business.id,
    name: business.name,
    verificationStatus: business.verificationStatus,
    adAccounts: business.adAccounts.map((account) => ({
      id: account.id,
      name: account.name,
      accountStatus: account.accountStatus,
      relationship: account.relationship
    }))
  }));
}
function buildPageLogItems(pages: FacebookPageAsset[]): Array<Record<string, unknown>> {
  return pages.map((page) => ({
    id: page.id,
    name: page.name,
    tasks: page.tasks
  }));
}

function buildPageDetailsLogItem(details: FacebookPageDetails): Record<string, unknown> {
  return {
    id: details.id,
    name: details.name,
    category: details.category,
    pictureUrl: details.pictureUrl,
    link: details.link
  };
}

function buildSourceObjectLogItems(sourceObjects: SourceObjectOption[]): Array<Record<string, unknown>> {
  return sourceObjects.map((sourceObject) => ({
    id: sourceObject.id,
    name: sourceObject.name,
    status: sourceObject.status ?? null,
    effectiveStatus: sourceObject.effective_status ?? null,
    configuredStatus: sourceObject.configured_status ?? null,
    accountId: sourceObject.account_id ?? null,
    campaignId: sourceObject.campaign_id ?? null
  }));
}

function toCompleteFacebookAuthorizationState(config: LocalStartupConfig): FacebookAuthorizationState | null {
  if (
    !config.accessToken?.trim() ||
    !config.accessTokenExpiresAt?.trim() ||
    Number.isNaN(Date.parse(config.accessTokenExpiresAt)) ||
    !config.facebookUserId?.trim() ||
    !config.facebookUserName?.trim()
  ) {
    return null;
  }

  return {
    accessToken: config.accessToken,
    accessTokenExpiresAt: config.accessTokenExpiresAt,
    facebookUserId: config.facebookUserId,
    facebookUserName: config.facebookUserName
  };
}

function getSoftwareConfigDir(): string {
  return app.isPackaged ? dirname(process.execPath) : process.cwd();
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

function defaultLocalStartupConfig(): LocalStartupConfig {
  const defaults = defaultAutomationConfig();
  return {
    operationMode: defaults.operationMode,
    authorizationMode: defaults.authorizationMode,
    accessToken: defaults.accessToken,
    accessTokenExpiresAt: defaults.accessTokenExpiresAt,
    facebookUserId: defaults.facebookUserId,
    facebookUserName: defaults.facebookUserName,
    facebookOAuthWorkerUrl: defaults.facebookOAuthWorkerUrl,
    copyInteractionMode: defaults.copyInteractionMode,
    createAdObjective: defaults.createAdObjective,
    createAdConversionLocation: defaults.createAdConversionLocation,
    createAdPerformanceGoal: defaults.createAdPerformanceGoal,
    metaApp: {
      appId: '',
      appSecret: '',
      clientToken: ''
    },
    proxy: defaults.proxy
  };
}

function readUnknownErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : '未知错误';
}

function redactExternalGraphApiError(message: string, secrets: string[]): string {
  return secrets
    .map((secret) => secret.trim())
    .filter(Boolean)
    .reduce((current, secret) => current.replaceAll(secret, '[REDACTED]'), message);
}
