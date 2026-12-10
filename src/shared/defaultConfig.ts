import type { AutomationConfig } from './types.js';

export const DEFAULT_CREATE_AD_NAMES = {
  campaignName: 'API-新互动广告系列',
  adsetName: 'API-新互动广告组',
  adName: 'API-新互动广告'
} as const;

export function defaultAutomationConfig(): AutomationConfig {
  return {
    authorizationProfileId: '', excelImportId: '', excelOperatorId: '',
    operationMode: 'copy',
    createAdAccounts: {},
    createAdApi: {
      targetAccountId: '',
      targetPageId: '',
      targetPixelId: '',
      format: 'single',
      materials: []
    },
    authorizationMode: 'facebook-server',
    accessToken: '',
    accessTokenExpiresAt: '',
    facebookUserId: '',
    facebookUserName: '',
    facebookOAuthWorkerUrl: '',
    apiVersion: 'v25.0',
    accountId: '',
    targetAccountIds: [],
    pageId: '',
    pixelId: '',
    sourceType: 'campaign',
    sourceName: '',
    sourceId: '',
    campaignName: '',
    adsetName: '',
    adName: '',
    sourceNamesByAccount: {},
    sourceIdsByAccount: {},
    copyCount: 1,
    copyInteractionMode: 'original-post',
    budgetLevel: 'campaign',
    createAdObjective: 'engagement',
    createAdConversionLocation: 'instagram-or-facebook',
    createAdPerformanceGoal: 'page-likes',
    createAdPrimaryText: '',
    createAdHeadline: '',
    createAdDescription: '',
    createAdSalesPixelId: '',
    createAdSalesPixelName: '',
    createAdSalesDatasetId: '',
    createAdSalesConversionEvent: 'purchase',
    createAdSalesWebsiteUrl: '',
    createAdSalesRegion: ['PH'],
    createAdSuggestedAudienceMinAge: '18',
    createAdSuggestedAudienceMaxAge: '65+' ,
    createAdSuggestedAudienceGender: 'all',
    createAdSuggestedAudienceDetailedTargeting: [],
    createAdPlacementMode: 'automatic',
    createAdPlacementControls: [],
    createAdEffectivePlacementControls: [],
    createAdLimitedPlacementControls: [],
    createAdExcludedPlacementControls: [],
    createAdCallToAction: 'LIKE_PAGE',

    enableAdvancedCreativeEnhancements: false,
    enableRequiredCreativeEnhancements: false,
    deepCopy: false,
    budget: 1,
    currency: 'USD',
    country: 'PH',
    startTime: buildDefaultStartTime(),
    timezone: 'Asia/Shanghai',
    initialStatus: 'INHERITED_FROM_SOURCE',
    executionMode: 'live',
    proxy: {
      enabled: false,
      type: 'http',
      host: '',
      port: 0,
      username: '',
      password: ''
    },

    createRules: true,
    ruleTemplate: {
      id: 'custom',
      name: '',
      applyLevel: '',
      enabled: true,
      conditionsJson: JSON.stringify(
        {
          evaluation_type: 'SCHEDULE',
          filters: [
            { field: '{{source_type}}.id', operator: 'IN', value: ['{{object_id}}'] },
            { field: 'entity_type', operator: 'EQUAL', value: '{{level}}' }
          ]
        },
        null,
        2
      ),
      actionJson: JSON.stringify(
        {},
        null,
        2
      ),
      schedule: 'SEMI_HOURLY'
    }
  };
}

function buildDefaultStartTime(): string {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hour = pad(date.getHours());
  const minute = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}
