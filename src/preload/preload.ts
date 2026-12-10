import { contextBridge, ipcRenderer } from 'electron';
import type {
  AdAccountOption,
  AdAccountAssetSummaryProgress,
  AutomationConfig,
  BusinessPortfolio,
  ConfigProfile,
  CustomMetaApiRequest,
  ExecutionLogEntry,
  ExecutionReport,
  ExternalGraphApiStatus,
  FacebookAppStatus,
  FacebookAuthorizationState,
  FacebookPermission,
  FacebookPageAsset,
  FacebookPageDetails,
  CreateAdPagePermissionIssue,
  FacebookOAuthRefreshRequest,
  FacebookOAuthRequest,
  FacebookOAuthResult,
  FacebookServerOAuthCallbackPayload,
  FacebookServerOAuthLinkRequest,
  FacebookServerOAuthLinkResult,
  FacebookServerOAuthRefreshRequest,
  FacebookServerOAuthRequest,
  LocalStartupConfig,
  MetaPreflightReport,
  MetaApiDebugEntry,
  ProxyConfig,
  ProxyLatencyReport,
  SavedRuleTemplate,
  SourceObjectOption,
  SourceType,
  TaskPreview,
  TaskResult,
  UserActionLogRequest,
  ValidationError
} from '../shared/types.js';

export interface AutomationExecutionResponse extends ExecutionReport {
  validationErrors: ValidationError[];
  warningConfirmationRequired?: boolean;
}

export interface ExportResultsResponse {
  canceled: boolean;
  filePath: string;
}

export interface StopExecutionResponse {
  stopped: boolean;
  alreadyRequested: boolean;
}

export interface FbAdsAutomationApi {
  loadAuthorizationProfiles(): Promise<import('../shared/authorizationProfiles.js').AuthorizationProfilesView>;
  selectAuthorizationProfile(id: string): Promise<import('../shared/authorizationProfiles.js').AuthorizationProfilesView>;
  addAuthorizationProfile(bmId: string, displayName: string): Promise<import('../shared/authorizationProfiles.js').AuthorizationProfilesView>;
  removeAuthorizationProfile(id: string): Promise<import('../shared/authorizationProfiles.js').AuthorizationProfilesView>;
  saveAuthorizationToken(config: AutomationConfig): Promise<import('../shared/authorizationProfiles.js').AuthorizationProfilesView>;
  importExcelBatch(): Promise<import('../shared/excelBatch.js').ExcelImportSession | null>;
  queryExcelImport(request: { importId: string; settings: AutomationConfig }): Promise<import('../shared/excelBatch.js').ExcelImportQueryResult>;
  queryExcelUserPages(request: { importId: string; userName: string; settings: AutomationConfig }): Promise<import('../shared/types.js').FacebookPageAsset[]>;
  queryAccountMaterials(request: { accountId: string; settings: AutomationConfig }): Promise<import('../shared/types.js').CreateAdApiAssets['targetMaterials']>;
  previewExcelBatch(request: import('../shared/excelBatch.js').ExcelBatchRequest): Promise<import('../shared/excelBatch.js').ExcelBatchPreview>;
  executeExcelBatch(planId: string): Promise<import('../shared/excelBatch.js').ExcelBatchReport>;
  writebackCurrentExcel(results: TaskResult[], config: AutomationConfig): Promise<import('../shared/excelBatch.js').ExcelWritebackResult | null>;
  retryExcelWriteback(batchId: string, saveAs?: boolean): Promise<import('../shared/excelBatch.js').ExcelWritebackResult>;
  searchCreateAdInterests(config: AutomationConfig, query: string): Promise<import('../shared/adsManagerSuggestedAudience.js').AdsManagerDetailedTargetingTarget[]>;
  loadLocalStartupConfig(): Promise<LocalStartupConfig>;
  saveLocalStartupConfig(config: AutomationConfig): Promise<void>;
  loadConfigProfiles(): Promise<ConfigProfile[]>;
  saveConfigProfile(config: AutomationConfig): Promise<ConfigProfile>;
  loadSavedRuleTemplates(): Promise<SavedRuleTemplate[]>;
  saveRuleTemplate(template: AutomationConfig['ruleTemplate']): Promise<SavedRuleTemplate>;
  listAdAccounts(config: AutomationConfig): Promise<AdAccountOption[]>;
  getAdAccountAssetSummary(config: AutomationConfig, accountId: string): Promise<AdAccountOption>;
  getAdAccountAssetSummaries(config: AutomationConfig, accountIds: string[], requestId: string): Promise<AdAccountOption[]>;
  onAdAccountAssetSummaryProgress(listener: (progress: AdAccountAssetSummaryProgress) => void): () => void;
  listBusinesses(config: AutomationConfig): Promise<BusinessPortfolio[]>;
  listPermissions(config: AutomationConfig): Promise<FacebookPermission[]>;
  sendCustomMetaApiRequest(config: AutomationConfig, request: CustomMetaApiRequest): Promise<unknown>;
  listPages(config: AutomationConfig): Promise<FacebookPageAsset[]>;
  validateCreateAdPagePermissions(config: AutomationConfig): Promise<CreateAdPagePermissionIssue[]>;
  getPageDetails(config: AutomationConfig, pageId: string): Promise<FacebookPageDetails>;
  listSourceObjects(config: AutomationConfig, accountId: string, sourceType: SourceType): Promise<SourceObjectOption[]>;
  getCopySourcePages(config: AutomationConfig, sourceId: string): Promise<{ pages: Array<{ id: string; name: string }>; unresolvedAds: number }>;
  listCreateAdApiAssets(config: AutomationConfig): Promise<import('../shared/types.js').CreateAdApiAssets>;
  uploadCreateAdMaterial(config: AutomationConfig): Promise<Array<{ accountId: string; asset?: import('../shared/types.js').CreateAdApiMaterialAsset; error?: string }> | null>;
  openCreateAdMaterialLibrary(accountId: string): Promise<void>;

  testProxy(proxy: ProxyConfig): Promise<ProxyLatencyReport>;
  createPreview(config: AutomationConfig): Promise<TaskPreview>;
  validateExecution(config: AutomationConfig): Promise<ValidationError[]>;
  runPreflight(config: AutomationConfig): Promise<MetaPreflightReport>;
  onExecutionLog(listener: (log: ExecutionLogEntry) => void): () => void;
  onMetaApiDebugEntry(listener: (entry: MetaApiDebugEntry) => void): () => void;
  getExternalGraphApiStatus(): Promise<ExternalGraphApiStatus>;
  onExternalGraphApiStatus(listener: (status: ExternalGraphApiStatus) => void): () => void;
  execute(config: AutomationConfig, warningsConfirmed?: boolean): Promise<AutomationExecutionResponse>;
  stopExecution(): Promise<StopExecutionResponse>;
  logUserAction(request: UserActionLogRequest): Promise<void>;
  exportResults(format: 'xlsx', results: TaskResult[]): Promise<ExportResultsResponse>;

  loadFacebookAuthorization(): Promise<FacebookAuthorizationState | null>;
  getFacebookAppStatus(): Promise<FacebookAppStatus>;
  facebookOAuth(request: FacebookOAuthRequest): Promise<FacebookOAuthResult>;
  facebookServerOAuth(request: FacebookServerOAuthRequest): Promise<FacebookOAuthResult>;
  createFacebookServerOAuthLink(request: FacebookServerOAuthLinkRequest): Promise<FacebookServerOAuthLinkResult>;
  onFacebookServerOAuthResult(listener: (payload: FacebookServerOAuthCallbackPayload) => void): () => void;
  refreshFacebookOAuth(request: FacebookOAuthRefreshRequest): Promise<FacebookOAuthResult>;
  refreshFacebookServerOAuth(request: FacebookServerOAuthRefreshRequest): Promise<FacebookOAuthResult>;
  clearFacebookAuthorization(): Promise<void>;
}

const api: FbAdsAutomationApi = {
  loadAuthorizationProfiles: () => ipcRenderer.invoke('automation:authorization-profiles-load'),
  selectAuthorizationProfile: id => ipcRenderer.invoke('automation:authorization-profiles-select', id),
  addAuthorizationProfile: (bmId, displayName) => ipcRenderer.invoke('automation:authorization-profiles-add', { bmId, displayName }),
  removeAuthorizationProfile: id => ipcRenderer.invoke('automation:authorization-profiles-remove', id),
  saveAuthorizationToken: config => ipcRenderer.invoke('automation:authorization-token-save', config),
  importExcelBatch: () => ipcRenderer.invoke('automation:excel-import'),
  queryExcelImport: (request) => ipcRenderer.invoke('automation:excel-query-import', request),
  queryExcelUserPages: (request) => ipcRenderer.invoke('automation:excel-user-pages', request),
  queryAccountMaterials: (request) => ipcRenderer.invoke('automation:account-materials', request),
  previewExcelBatch: request => ipcRenderer.invoke('automation:excel-preview', request),
  executeExcelBatch: planId => ipcRenderer.invoke('automation:excel-execute', planId),
  writebackCurrentExcel: (results, config) => ipcRenderer.invoke('automation:excel-writeback-current', { results, config }),
  retryExcelWriteback: (batchId, saveAs = false) => ipcRenderer.invoke('automation:excel-writeback', { batchId, saveAs }),
  getCopySourcePages: (config, sourceId) => ipcRenderer.invoke('automation:copy-source-pages', { config, sourceId }),
  searchCreateAdInterests: (config, query) => ipcRenderer.invoke('automation:search-create-ad-interests', { config, query }),
  loadLocalStartupConfig: () =>
    ipcRenderer.invoke('automation:load-local-config') as Promise<LocalStartupConfig>,
  saveLocalStartupConfig: (config) =>
    ipcRenderer.invoke('automation:save-local-config', config) as Promise<void>,
  loadConfigProfiles: () => ipcRenderer.invoke('automation:load-config-profiles') as Promise<ConfigProfile[]>,
  saveConfigProfile: (config) =>
    ipcRenderer.invoke('automation:save-config-profile', config) as Promise<ConfigProfile>,
  loadSavedRuleTemplates: () =>
    ipcRenderer.invoke('automation:load-rule-templates') as Promise<SavedRuleTemplate[]>,
  saveRuleTemplate: (template) =>
    ipcRenderer.invoke('automation:save-rule-template', template) as Promise<SavedRuleTemplate>,
  listAdAccounts: (config) =>
    ipcRenderer.invoke('automation:list-ad-accounts', config) as Promise<AdAccountOption[]>,
  getAdAccountAssetSummary: (config, accountId) =>
    ipcRenderer.invoke('automation:get-ad-account-asset-summary', { config, accountId }) as Promise<AdAccountOption>,
  getAdAccountAssetSummaries: (config, accountIds, requestId) =>
    ipcRenderer.invoke('automation:get-ad-account-asset-summaries', { config, accountIds, requestId }) as Promise<AdAccountOption[]>,
  onAdAccountAssetSummaryProgress: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: AdAccountAssetSummaryProgress) => listener(progress);
    ipcRenderer.on('automation:ad-account-asset-summary-progress', handler);
    return () => ipcRenderer.removeListener('automation:ad-account-asset-summary-progress', handler);
  },
  listBusinesses: (config) =>
    ipcRenderer.invoke('automation:list-businesses', config) as Promise<BusinessPortfolio[]>,
  listPermissions: (config) =>
    ipcRenderer.invoke('automation:list-permissions', config) as Promise<FacebookPermission[]>,
  sendCustomMetaApiRequest: (config, request) =>
    ipcRenderer.invoke('automation:send-custom-meta-api-request', { config, request }) as Promise<unknown>,
  listPages: (config) =>
    ipcRenderer.invoke('automation:list-pages', config) as Promise<FacebookPageAsset[]>,
  validateCreateAdPagePermissions: (config) =>
    ipcRenderer.invoke('automation:validate-create-ad-page-permissions', config) as Promise<CreateAdPagePermissionIssue[]>,
  getPageDetails: (config, pageId) =>
    ipcRenderer.invoke('automation:get-page-details', { config, pageId }) as Promise<FacebookPageDetails>,
  listSourceObjects: (config, accountId, sourceType) =>
    ipcRenderer.invoke('automation:list-source-objects', { config, accountId, sourceType }) as Promise<SourceObjectOption[]>,
  listCreateAdApiAssets: (config) => ipcRenderer.invoke('automation:list-create-ad-api-assets', config),
  uploadCreateAdMaterial: (config) => ipcRenderer.invoke('automation:upload-create-ad-material', config),
  openCreateAdMaterialLibrary: (accountId) =>
    ipcRenderer.invoke('automation:open-create-ad-material-library', accountId) as Promise<void>,

  testProxy: (proxy) => ipcRenderer.invoke('automation:test-proxy', proxy) as Promise<ProxyLatencyReport>,
  createPreview: (config) => ipcRenderer.invoke('automation:create-preview', config) as Promise<TaskPreview>,
  validateExecution: (config) => ipcRenderer.invoke('automation:validate-execution', config) as Promise<ValidationError[]>,
  runPreflight: (config) => ipcRenderer.invoke('automation:preflight', config) as Promise<MetaPreflightReport>,
  onExecutionLog: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, log: ExecutionLogEntry) => listener(log);
    ipcRenderer.on('automation:execution-log', handler);
    return () => {
      ipcRenderer.removeListener('automation:execution-log', handler);
    };
  },
  execute: (config, warningsConfirmed = false) =>
    ipcRenderer.invoke('automation:execute', config, warningsConfirmed) as Promise<AutomationExecutionResponse>,
  stopExecution: () =>
    ipcRenderer.invoke('automation:stop-execution') as Promise<StopExecutionResponse>,
  logUserAction: (request) =>
    ipcRenderer.invoke('automation:log-user-action', request) as Promise<void>,
  exportResults: (format, results) =>
    ipcRenderer.invoke('automation:export-results', { format, results }) as Promise<ExportResultsResponse>,

  loadFacebookAuthorization: () =>
    ipcRenderer.invoke('automation:facebook-authorization-load') as Promise<FacebookAuthorizationState | null>,
  getFacebookAppStatus: () =>
    ipcRenderer.invoke('automation:facebook-app-status') as Promise<FacebookAppStatus>,
  facebookOAuth: (request) =>
    ipcRenderer.invoke('automation:facebook-oauth', request) as Promise<FacebookOAuthResult>,
  facebookServerOAuth: (request) =>
    ipcRenderer.invoke('automation:facebook-server-oauth', request) as Promise<FacebookOAuthResult>,
  createFacebookServerOAuthLink: (request) =>
    ipcRenderer.invoke('automation:facebook-server-oauth-link', request) as Promise<FacebookServerOAuthLinkResult>,
  onFacebookServerOAuthResult: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: FacebookServerOAuthCallbackPayload) => listener(payload);
    ipcRenderer.on('automation:facebook-server-oauth-result', handler);
    return () => {
      ipcRenderer.removeListener('automation:facebook-server-oauth-result', handler);
    };
  },
  onMetaApiDebugEntry: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, entry: MetaApiDebugEntry) => listener(entry);
    ipcRenderer.on('automation:meta-api-debug', handler);
    return () => ipcRenderer.removeListener('automation:meta-api-debug', handler);
  },
  getExternalGraphApiStatus: () =>
    ipcRenderer.invoke('automation:external-graph-api-status') as Promise<ExternalGraphApiStatus>,
  onExternalGraphApiStatus: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, status: ExternalGraphApiStatus) => listener(status);
    ipcRenderer.on('automation:external-graph-api-status', handler);
    return () => ipcRenderer.removeListener('automation:external-graph-api-status', handler);
  },
  refreshFacebookOAuth: (request) =>
    ipcRenderer.invoke('automation:facebook-oauth-refresh', request) as Promise<FacebookOAuthResult>,
  refreshFacebookServerOAuth: (request) =>
    ipcRenderer.invoke('automation:facebook-server-oauth-refresh', request) as Promise<FacebookOAuthResult>,
  clearFacebookAuthorization: () =>
    ipcRenderer.invoke('automation:facebook-authorization-clear') as Promise<void>
};

contextBridge.exposeInMainWorld('fbAdsAutomation', api);
