import { formatCreateAdObjectiveLabel } from '../../shared/createAdObjective.js';
import { shouldCreateAutomaticRule } from '../../shared/ruleTemplateState.js';
import {
  resolveSourceIdForAccount,
  resolveSourceNameForAccount,
  resolveTargetAccountIds
} from '../../shared/sourceMapping.js';
import type { AutomationConfig, PlannedTask, TaskPreview } from '../../shared/types.js';
import { apiScheduleTime } from './apiScheduleTime.js';
import { createAdAccountIds, configForCreateAdAccount } from '../../shared/createAdAccounts.js';
import { validateConfig } from './validation.js';
import { isBlockingValidationError } from '../../shared/directCreateAd.js';

export function createTaskPreview(config: AutomationConfig): TaskPreview {
  const createAdMode = config.operationMode === 'create-ad';
  const validationErrors = validateConfig(config);
  if (validationErrors.some(isBlockingValidationError)) {
    return {
      tasks: [],
      summary: {
        total: 0,
        batchCount: 0,
        firstStartTime: '',
        lastStartTime: ''
      },
      validationErrors
    };
  }

  const accountIds = createAdMode
    ? createAdAccountIds(config)
    : resolveTargetAccountIds(config);
  const taskCountPerAccount = createAdMode ? 1 : config.copyCount;
  const taskAccounts = accountIds.flatMap((accountId) => Array.from({ length: taskCountPerAccount }, () => accountId));
  const sharedConfig = config;
  const tasks: PlannedTask[] = taskAccounts.map((accountId, taskIndex) => {
    const config = createAdMode ? configForCreateAdAccount(sharedConfig, accountId) : sharedConfig;
    const index = taskIndex + 1;
    const sourceId = createAdMode
      ? ''
      : resolveSourceIdForAccount(config, accountId, accountIds);
    const sourceName = createAdMode
      ? `${formatCreateAdObjectiveLabel(config.createAdObjective)}广告创建`
      : resolveSourceNameForAccount(config, accountId, accountIds);
    return {
      id: `task-${index}`,
      index,
      operationMode: config.operationMode,
      createAdContext: createAdMode
        ? {
          type: 'api',
          targetAccountId: config.createAdApi.targetAccountId.trim(),
          targetPageId: config.createAdApi.targetPageId.trim(),
          targetPixelId: config.createAdApi.targetPixelId.trim(),
          format: config.createAdApi.format,
          materials: structuredClone(config.createAdApi.materials)
        }
        : { type: 'copy' },
      sourceType: config.sourceType,
      sourceName,
      sourceId,
      campaignName: config.campaignName,
      adsetName: config.adsetName,
      adName: config.adName,
      accountId,
      accountName: createAdMode
        ? (config.createAdAccounts[accountId]?.accountName?.trim() || accountId)
        : accountId,
      pageId: createAdMode ? config.createAdApi.targetPageId.trim() : config.pageId,
      copyInteractionMode: config.copyInteractionMode,
      budgetLevel: config.budgetLevel,
      createAdObjective: config.createAdObjective,
      createAdConversionLocation: config.createAdConversionLocation,
      createAdPerformanceGoal: config.createAdPerformanceGoal,
      createAdPrimaryText: config.createAdPrimaryText,
      createAdHeadline: config.createAdHeadline,
      createAdDescription: config.createAdDescription,
      createAdSalesPixelId: config.createAdSalesPixelId,
      createAdSalesPixelName: config.createAdSalesPixelName,
      createAdSalesDatasetId: config.createAdSalesDatasetId,
      createAdSalesConversionEvent: config.createAdSalesConversionEvent,
      createAdSalesWebsiteUrl: config.createAdSalesWebsiteUrl,
      createAdSalesRegion: config.createAdSalesRegion,
      createAdSuggestedAudienceMinAge: config.createAdSuggestedAudienceMinAge,
      createAdSuggestedAudienceMaxAge: config.createAdSuggestedAudienceMaxAge,
      createAdSuggestedAudienceGender: config.createAdSuggestedAudienceGender,
      createAdSuggestedAudienceDetailedTargeting: config.createAdSuggestedAudienceDetailedTargeting,
      createAdPlacementMode: config.createAdPlacementMode,
      createAdPlacementControls: config.createAdPlacementControls,
      createAdEffectivePlacementControls: config.createAdEffectivePlacementControls,
      createAdLimitedPlacementControls: config.createAdLimitedPlacementControls,
      createAdExcludedPlacementControls: config.createAdExcludedPlacementControls,
      createAdCallToAction: config.createAdCallToAction,
      enableAdvancedCreativeEnhancements: config.enableAdvancedCreativeEnhancements,
      enableRequiredCreativeEnhancements: config.enableRequiredCreativeEnhancements,
      deepCopy: false,
      budget: config.budget,
      currency: config.currency,
      country: config.country,
      scheduledStartTime: apiScheduleTime(config.startTime, config.timezone),
      timezone: config.timezone,
      initialStatus: createAdMode
        ? config.initialStatus === 'ACTIVE' ? 'ACTIVE' : 'PAUSED'
        : config.initialStatus,
      ruleTemplateId: shouldCreateAutomaticRule(config) ? config.ruleTemplate.id : '',
      status: 'pending'
    };
  });

  return {
    tasks,
    summary: {
      total: tasks.length,
      batchCount: new Set(tasks.map((task) => task.scheduledStartTime)).size,
      firstStartTime: tasks[0]?.scheduledStartTime ?? '',
      lastStartTime: tasks[tasks.length - 1]?.scheduledStartTime ?? ''
    },
    validationErrors: []
  };
}
