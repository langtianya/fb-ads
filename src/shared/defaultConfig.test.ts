import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from './defaultConfig.js';

describe('defaultAutomationConfig', () => {
  it('uses a future start time by default', () => {
    const config = defaultAutomationConfig();

    expect(new Date(config.startTime).getTime()).toBeGreaterThan(Date.now());
  });

  it('does not prefill a proxy port by default', () => {
    const config = defaultAutomationConfig();

    expect(config.proxy.port).toBe(0);
  });

  it('uses live execution mode by default', () => {
    const config = defaultAutomationConfig();

    expect(config.executionMode).toBe('live');
  });

  it('inherits the source delivery status by default', () => {
    const config = defaultAutomationConfig();

    expect(config.initialStatus).toBe('INHERITED_FROM_SOURCE');
  });

  it('uses campaign budget by default', () => {
    const config = defaultAutomationConfig();

    expect(config.budgetLevel).toBe('campaign');
  });

  it('defaults direct-creation targeting to the Philippines and Beijing time', () => {
    const config = defaultAutomationConfig();

    expect(config.createAdSalesRegion).toEqual(['PH']);
    expect(config.country).toBe('PH');
    expect(config.timezone).toBe('Asia/Shanghai');
    expect(config.createAdConversionLocation).toBe('instagram-or-facebook');
    expect(config.createAdPerformanceGoal).toBe('page-likes');
    expect(config.createAdCallToAction).toBe('LIKE_PAGE');
  });

  it('enables original-post creative enhancement groups by default', () => {
    const config = defaultAutomationConfig();

    expect(config.copyInteractionMode).toBe('original-post');
    expect(config.enableAdvancedCreativeEnhancements).toBe(false);
    expect(config.enableRequiredCreativeEnhancements).toBe(false);
  });

  it('starts with an empty local Facebook authorization', () => {
    const config = defaultAutomationConfig();

    expect(config.authorizationMode).toBe('facebook-server');
    expect(config.accessToken).toBe('');
    expect(config.accessTokenExpiresAt).toBe('');
    expect(config.facebookUserId).toBe('');
    expect(config.facebookUserName).toBe('');
    expect(config.facebookOAuthWorkerUrl).toBe('');
    expect(config).not.toHaveProperty('metaApp');
  });

  it('does not prefill a fake ad account by default', () => {
    const config = defaultAutomationConfig();

    expect(config.accountId).toBe('');
    expect(config.targetAccountIds).toEqual([]);
  });

  it('does not prefill a page id because the current flow is account and source based', () => {
    const config = defaultAutomationConfig();

    expect(config.pageId).toBe('');
  });

  it('starts with empty rename targets for copy mode', () => {
    const config = defaultAutomationConfig();

    expect(config.campaignName).toBe('');
    expect(config.adsetName).toBe('');
    expect(config.adName).toBe('');
  });

  it('starts create-ad copy fields empty', () => {
    const config = defaultAutomationConfig();

    expect(config.createAdPrimaryText).toBe('');
    expect(config.createAdHeadline).toBe('');
    expect(config.createAdDescription).toBe('');
    expect(config.createAdSuggestedAudienceDetailedTargeting).toEqual([]);
  });

  it('starts automatic rule settings in add-then-enabled mode by default', () => {
    const config = defaultAutomationConfig();
    const action = JSON.parse(config.ruleTemplate.actionJson) as Record<string, unknown>;
    const conditions = JSON.parse(config.ruleTemplate.conditionsJson) as {
      filters: Array<{ field: string; operator: string; value: unknown }>;
    };

    expect(config.createRules).toBe(true);
    expect(config.ruleTemplate.id).toBe('custom');
    expect(config.ruleTemplate.name).toBe('');
    expect(config.ruleTemplate.applyLevel).toBe('');
    expect(config.ruleTemplate.enabled).toBe(true);
    expect(config.ruleTemplate.schedule).toBe('SEMI_HOURLY');
    expect(action).toEqual({});
    expect(conditions).toEqual({
      evaluation_type: 'SCHEDULE',
      filters: [
        { field: '{{source_type}}.id', operator: 'IN', value: ['{{object_id}}'] },
        { field: 'entity_type', operator: 'EQUAL', value: '{{level}}' }
      ]
    });
  });

});
