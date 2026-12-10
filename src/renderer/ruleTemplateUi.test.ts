import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../shared/defaultConfig.js';
import { buildRuleActionJson, buildRuleTemplateFrameState, isRuleConditionValueValid } from './ruleTemplateUi.js';

describe('ruleTemplateUi', () => {
  it('shows action labels that match the selected Meta rule apply level', () => {
    const config = defaultAutomationConfig();

    const campaignFrame = buildRuleTemplateFrameState({
      ...config,
      ruleTemplate: {
        ...config.ruleTemplate,
        applyLevel: 'campaign',
        actionJson: buildRuleActionJson('pause_adset')
      }
    });
    expect(campaignFrame.actionOptions.map((option) => option.label).filter(Boolean)).toEqual([
      '关闭广告系列',
      '开启广告系列',
      '只发送通知'
    ]);

    const adFrame = buildRuleTemplateFrameState({
      ...config,
      ruleTemplate: {
        ...config.ruleTemplate,
        applyLevel: 'ad',
        actionJson: buildRuleActionJson('activate_adset')
      }
    });
    expect(adFrame.actionOptions.map((option) => option.label).filter(Boolean)).toEqual([
      '关闭广告',
      '开启广告',
      '只发送通知'
    ]);
  });

  it('rejects negative rule condition values', () => {
    expect(isRuleConditionValueValid('-1')).toBe(false);
    expect(isRuleConditionValueValid('-0.01')).toBe(false);
    expect(isRuleConditionValueValid('0')).toBe(true);
    expect(isRuleConditionValueValid('1000')).toBe(true);
  });
});
