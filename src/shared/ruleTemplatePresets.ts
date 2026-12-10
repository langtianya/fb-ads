import type { AutomationConfig, RuleTemplate } from './types.js';

export interface RuleTemplatePreset {
  id: string;
  label: string;
  template: RuleTemplate;
}

export const RULE_TEMPLATE_PRESETS: RuleTemplatePreset[] = [];

export function getRuleTemplatePreset(id: string): RuleTemplate | undefined {
  const preset = RULE_TEMPLATE_PRESETS.find((item) => item.id === id);
  return preset ? cloneRuleTemplate(preset.template) : undefined;
}

export function createCustomRuleTemplate(current: RuleTemplate): RuleTemplate {
  return {
    ...cloneRuleTemplate(current),
    id: 'custom'
  };
}

export function applyRuleTemplateSelection(config: AutomationConfig, presetId: string): AutomationConfig {
  const ruleTemplate = presetId === 'custom'
    ? createCustomRuleTemplate(config.ruleTemplate)
    : getRuleTemplatePreset(presetId);

  if (!ruleTemplate) {
    return config;
  }

  return {
    ...config,
    createRules: true,
    ruleTemplate
  };
}

export function resolveRuleTemplateSelectionId(templateId: string): string {
  return RULE_TEMPLATE_PRESETS.some((preset) => preset.id === templateId) ? templateId : 'custom';
}

function cloneRuleTemplate(template: RuleTemplate): RuleTemplate {
  return { ...template };
}
