import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from './defaultConfig.js';
import {
  applyRuleTemplateSelection,
  getRuleTemplatePreset,
  RULE_TEMPLATE_PRESETS
} from './ruleTemplatePresets.js';

describe('rule template presets', () => {
  it('does not expose the old 20 USD campaign pause preset', () => {
    expect(RULE_TEMPLATE_PRESETS).toEqual([]);
    expect(getRuleTemplatePreset('campaign_pause_today_spend_20')).toBeUndefined();

    const config = defaultAutomationConfig();
    const nextConfig = applyRuleTemplateSelection(config, 'campaign_pause_today_spend_20');

    expect(nextConfig).toBe(config);
  });
});
