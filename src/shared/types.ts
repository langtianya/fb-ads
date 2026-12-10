import type { AdsManagerCallToActionValue } from './adsManagerCallToActions.js';
import type {
  AdsManagerDetailedTargetingTarget,
  AdsManagerSuggestedAudienceGender,
  AdsManagerSuggestedAudienceMaxAge,
  AdsManagerSuggestedAudienceMinAge
} from './adsManagerSuggestedAudience.js';

export type SourceType = 'campaign' | 'adset';
export type BudgetLevel = 'adset' | 'campaign';
export type InitialStatus = 'INHERITED_FROM_SOURCE' | 'PAUSED' | 'ACTIVE';
export type CopyInteractionMode = 'original-post' | 'non-original-post';
export interface CreateAdApiConfig {
  targetAccountId: string;
  targetPageId: string;
  targetPixelId: string;
  format: 'single' | 'carousel' | 'flexible';
  materials: Array<Pick<CreateAdApiMaterialAsset, 'kind' | 'id'> & { name?: string }>;
}
export type CreateAdApiCreativeMode =
  | 'image'
  | 'video'
  | 'image-carousel'
  | 'video-carousel'
  | 'mixed-carousel'
  | 'flexible-image'
  | 'flexible-video'
  | 'flexible-mixed';
export interface CreateAdApiMaterialAsset {
  kind: 'image' | 'video';
  id: string;
  name: string;
  pictureUrl?: string;
  width?: number;
  height?: number;
  duration?: number;
  status?: string;
  uploadOutcome?: 'matched' | 'uploaded';
}
export type CreateAdContext =
  | { type: 'copy' }
  | ({ type: 'api' } & CreateAdApiConfig);
export type OperationMode = 'copy' | 'create-ad';
export type CreateAdObjective = 'sales' | 'engagement';
export type CreateAdConversionLocation = 'website' | 'instagram-or-facebook';
export type CreateAdPerformanceGoal = 'page-visits' | 'page-likes';
export type CreateAdPlacementMode = '' | 'automatic' | 'manual';
export interface AdsManagerPlacementSelection {
  id: string;
  label: string;
  group: string;
  checked: boolean;
}
export type CreateAdPlacementProvenance = 'api' | 'platform-inferred' | 'catalog-inferred';
export interface CreateAdAutomaticPlacementSelection extends AdsManagerPlacementSelection {
  provenance: CreateAdPlacementProvenance;
}
export type CreateAdSalesConversionEvent = 'purchase';
export type ExecutionMode = 'simulation' | 'live';
export type TaskStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped';
export type LogLevel = 'info' | 'success' | 'warning' | 'error';
export type ProxyType = 'http' | 'https' | 'socks5';
export type AuthorizationMode = 'facebook-device' | 'facebook-server' | 'access-token';

export interface UserActionLogRequest {
  action: string;
  details?: Record<string, unknown>;
}

export interface AdAccountAssetSummaryProgress {
  requestId: string;
  current: number;
  total: number;
  accountId: string;
  phase: 'started' | 'completed';
  summary?: AdAccountOption;
}

export interface ProxyConfig {
  enabled: boolean;
  type: ProxyType;
  host: string;
  port: number;
  username: string;
  password: string;
}

export type FacebookOAuthStatus = 'disconnected' | 'connected' | 'permission-missing' | 'expired';

export interface FacebookOAuthRequest {
  apiVersion: string;
}

export interface FacebookOAuthRefreshRequest {
  apiVersion: string;
  accessToken: string;
}

export interface FacebookServerOAuthRequest {
  apiVersion: string;
  serverUrl: string;
}

export interface FacebookServerOAuthLinkRequest {
  apiVersion: string;
  serverUrl: string;
}

export interface FacebookServerOAuthLinkResult {
  authorizationProfileId?: string;
  success: boolean;
  authorizationUrl?: string;
  desktopRedirectUri?: string;
  state?: string;
  error?: string;
}

export interface FacebookServerOAuthCallbackPayload {
  serverUrl: string;
  state: string;
  result: FacebookOAuthResult;
}

export interface FacebookServerOAuthRefreshRequest {
  apiVersion: string;
  accessToken: string;
}

export interface FacebookOAuthResult {
  authorizationProfileId?: string;
  success: boolean;
  status: FacebookOAuthStatus;
  accessToken?: string;
  expiresAt?: string;
  facebookUserId?: string;
  facebookUserName?: string;
  grantedScopes?: string[];
  missingScopes?: string[];
  error?: string;
}

export interface FacebookAuthorizationState {
  accessToken: string;
  accessTokenExpiresAt: string;
  facebookUserId: string;
  facebookUserName: string;
}

export interface FacebookPermission {
  permission: string;
  status: string;
}

export interface FacebookAppStatus {
  configured: boolean;
  error?: string;
}

export interface LocalMetaAppConfig {
  appId: string;
  appSecret: string;
  clientToken?: string;
}

export interface ExternalGraphApiConfig {
  enabled: boolean;
  port: number;
  token: string;
}

export type ExternalGraphApiStatusKind =
  | 'disabled'
  | 'listening'
  | 'authentication-not-configured'
  | 'connected'
  | 'error';

export interface ExternalGraphApiStatus {
  kind: ExternalGraphApiStatusKind;
  port: number | null;
  error: string;
}

export interface LocalStartupConfig {
  authorizationMode?: AuthorizationMode;
  accessToken?: string;
  accessTokenExpiresAt?: string;
  facebookUserId?: string;
  facebookUserName?: string;
  facebookOAuthWorkerUrl?: string;
  operationMode?: OperationMode;
  copyInteractionMode?: CopyInteractionMode;
  createAdObjective?: CreateAdObjective;
  createAdConversionLocation?: CreateAdConversionLocation;
  createAdPerformanceGoal?: CreateAdPerformanceGoal;
  metaApp?: LocalMetaAppConfig;
  externalGraphApi?: ExternalGraphApiConfig;
  proxy?: ProxyConfig;
}

export type ProxyLatencyGrade = 'good' | 'normal' | 'poor';

export interface ProxyLatencyReport {
  ok: boolean;
  grade: ProxyLatencyGrade;
  averageMs: number;
  maxMs: number;
  minMs: number;
  attempts: number;
  errorMessage: string;
}

export interface RuleTemplate {
  id: string;
  name: string;
  applyLevel: '' | 'campaign' | 'adset' | 'ad';
  enabled: boolean;
  conditionsJson: string;
  actionJson: string;
  schedule: string;
}

export interface AutomationConfig {
  authorizationProfileId: string;
  excelImportId: string;
  excelOperatorId: string;
  operationMode: OperationMode;
  createAdApi: CreateAdApiConfig;
  createAdAccounts: Record<string, {
    accountName?: string;
    currency: string;
    timezone: string;
    targetPageId: string;
    targetPixelId: string;
    materials: CreateAdApiConfig['materials'];
  }>;
  authorizationMode: AuthorizationMode;
  accessToken: string;
  accessTokenExpiresAt: string;
  facebookUserId: string;
  facebookUserName: string;
  facebookOAuthWorkerUrl: string;
  apiVersion: string;
  accountId: string;
  targetAccountIds: string[];
  pageId: string;
  pixelId: string;
  sourceType: SourceType;
  sourceName: string;
  sourceId: string;
  campaignName: string;
  adsetName: string;
  adName: string;
  sourceNamesByAccount: Record<string, string>;
  sourceIdsByAccount: Record<string, string>;
  copyCount: number;
  copyInteractionMode: CopyInteractionMode;
  budgetLevel: BudgetLevel;
  createAdObjective: CreateAdObjective;
  createAdConversionLocation: CreateAdConversionLocation;
  createAdPerformanceGoal: CreateAdPerformanceGoal;
  createAdPrimaryText: string;
  createAdHeadline: string;
  createAdDescription: string;
  createAdSalesPixelId: string;
  createAdSalesPixelName: string;
  createAdSalesDatasetId: string;
  createAdSalesConversionEvent: CreateAdSalesConversionEvent;
  createAdSalesWebsiteUrl: string;
  createAdSalesRegion: string[];
  createAdSuggestedAudienceMinAge: AdsManagerSuggestedAudienceMinAge | '';
  createAdSuggestedAudienceMaxAge: AdsManagerSuggestedAudienceMaxAge | '';
  createAdSuggestedAudienceGender: AdsManagerSuggestedAudienceGender | '';
  createAdSuggestedAudienceDetailedTargeting: AdsManagerDetailedTargetingTarget[];
  createAdPlacementMode: CreateAdPlacementMode;
  createAdPlacementControls: AdsManagerPlacementSelection[];
  createAdEffectivePlacementControls: CreateAdAutomaticPlacementSelection[];
  createAdLimitedPlacementControls: CreateAdAutomaticPlacementSelection[];
  createAdExcludedPlacementControls: CreateAdAutomaticPlacementSelection[];
  createAdCallToAction: AdsManagerCallToActionValue | '';

  enableAdvancedCreativeEnhancements: boolean;
  enableRequiredCreativeEnhancements: boolean;
  deepCopy: boolean;
  budget: number;
  currency: string;
  country: string;
  startTime: string;
  timezone: string;
  initialStatus: InitialStatus;
  executionMode: ExecutionMode;
  proxy: ProxyConfig;

  createRules: boolean;
  ruleTemplate: RuleTemplate;
}

export interface ConfigProfile {
  id: string;
  name: string;
  updatedAt: string;
  config: AutomationConfig;
}

export interface SavedRuleTemplate {
  id: string;
  name: string;
  updatedAt: string;
  template: RuleTemplate;
}

export interface AdAccountOption {
  id: string;
  name: string;
  account_status?: number;
  currency?: string;
  timezone_name?: string;
  campaignCount?: number;
  campaignNames?: string[];
  adsetCount?: number;
  adsetNames?: string[];
  adCount?: number;
  adNames?: string[];
}

export type BusinessAdAccountRelationship = 'owned' | 'client';

export interface BusinessAdAccount {
  id: string;
  name: string;
  accountStatus: number | null;
  relationship: BusinessAdAccountRelationship;
}

export interface BusinessPortfolio {
  id: string;
  name: string;
  verificationStatus: string | null;
  adAccounts: BusinessAdAccount[];
}

export interface FacebookPageAsset {
  id: string;
  name: string;
  tasks: string[];
}

export interface CreateAdPagePermissionIssue {
  accountId: string;
  pageId: string;
  message: string;
}

export interface MetaPixelAsset { id: string; name: string; }
export interface CreateAdApiAssets {
  account: AdAccountOption;
  pages: FacebookPageAsset[];
  pixels: MetaPixelAsset[];
  targetMaterials: CreateAdApiMaterialAsset[];
}

export interface FacebookPageDetails {
  id: string;
  name: string;
  category: string | null;
  pictureUrl: string | null;
  link: string | null;
}

export interface SourceObjectOption {
  id: string;
  name: string;
  status?: string;
  effective_status?: string;
  configured_status?: string;
  account_id?: string;
  campaign_id?: string;
}

export interface ValidationError {
  field: keyof AutomationConfig | `ruleTemplate.${keyof RuleTemplate}` | `proxy.${keyof ProxyConfig}`;
  message: string;
  severity?: 'error' | 'warning';
}

export interface PlannedTask {
  id: string;
  index: number;
  operationMode: OperationMode;
  createAdContext: CreateAdContext;
  sourceType: SourceType;
  sourceName: string;
  sourceId: string;
  campaignName: string;
  adsetName: string;
  adName: string;
  accountId: string;
  accountName?: string;
  pageId: string;
  copyInteractionMode: CopyInteractionMode;
  budgetLevel: BudgetLevel;
  createAdObjective: CreateAdObjective;
  createAdConversionLocation: CreateAdConversionLocation;
  createAdPerformanceGoal: CreateAdPerformanceGoal;
  createAdPrimaryText: string;
  createAdHeadline: string;
  createAdDescription: string;
  createAdSalesPixelId: string;
  createAdSalesPixelName: string;
  createAdSalesDatasetId: string;
  createAdSalesConversionEvent: CreateAdSalesConversionEvent;
  createAdSalesWebsiteUrl: string;
  createAdSalesRegion: string[];
  createAdSuggestedAudienceMinAge: AdsManagerSuggestedAudienceMinAge | '';
  createAdSuggestedAudienceMaxAge: AdsManagerSuggestedAudienceMaxAge | '';
  createAdSuggestedAudienceGender: AdsManagerSuggestedAudienceGender | '';
  createAdSuggestedAudienceDetailedTargeting: AdsManagerDetailedTargetingTarget[];
  createAdPlacementMode: CreateAdPlacementMode;
  createAdPlacementControls: AdsManagerPlacementSelection[];
  createAdEffectivePlacementControls: CreateAdAutomaticPlacementSelection[];
  createAdLimitedPlacementControls: CreateAdAutomaticPlacementSelection[];
  createAdExcludedPlacementControls: CreateAdAutomaticPlacementSelection[];
  createAdCallToAction: AdsManagerCallToActionValue | '';
  enableAdvancedCreativeEnhancements: boolean;
  enableRequiredCreativeEnhancements: boolean;
  deepCopy: boolean;
  budget: number;
  currency: string;
  country: string;
  scheduledStartTime: string;
  timezone: string;
  initialStatus: InitialStatus;
  ruleTemplateId: string;
  status: TaskStatus;
}

export interface TaskPreview {
  tasks: PlannedTask[];
  summary: {
    total: number;
    batchCount: number;
    firstStartTime: string;
    lastStartTime: string;
  };
  validationErrors: ValidationError[];
}

export interface ExecutionLogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  message: string;
  waitUntil?: string;
  waitMs?: number;
  details?: Record<string, unknown>;
}

export interface MetaApiDebugEntry {
  id: string;
  sequence: number;
  attempt: number;
  tokenContext: 'user' | 'page' | 'none';
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  method: 'GET' | 'POST';
  path: string;
  url: string;
  requestHeaders: Record<string, string>;
  requestPayload: Record<string, unknown>;
  status: number | null;
  statusText: string;
  responseHeaders: Record<string, string>;
  responseBody: unknown;
  networkError: string;
  source?: 'internal' | 'external';
}

export interface CustomMetaApiRequest {
  method: 'GET' | 'POST';
  url: string;
}

export interface TaskResult {
  taskId: string;
  index: number;
  accountId: string;
  status: TaskStatus;
  sourceName: string;
  sourceId: string;
  newObjectId: string;
  completedSteps: string;
  failedStep: string;
  errorMessage: string;
  /** Post-create delivery/status text returned by Meta, if checked. */
  deliveryStatus?: string;
  suggestedAction: string;
  manualReview: boolean;
  startedAt: string;
  finishedAt: string;
}

export interface ExecutionReport {
  logs: ExecutionLogEntry[];
  results: TaskResult[];
  summary: {
    total: number;
    success: number;
    failed: number;
    skipped: number;
    partialSuccess: number;
    manualReview: number;
  };
}

export type PreflightCheckStatus = 'success' | 'warning' | 'failed' | 'skipped';

export interface PreflightCheck {
  id: string;
  label: string;
  status: PreflightCheckStatus;
  message: string;
  detail: string;
}

export interface MetaPreflightReport {
  checkedAt: string;
  ok: boolean;
  checks: PreflightCheck[];
  summary: Record<PreflightCheckStatus, number>;
}
