import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import { validateConfig } from './validation.js';

function validConfigPatch() {
  return {
    accountId: 'act_1',
    targetAccountIds: ['act_1'],
    sourceId: '100',
    sourceIdsByAccount: { act_1: '100' },
    startTime: '2099-01-01T00:00'
  };
}

function buildCopyConfig(overrides: Record<string, unknown> = {}) {
  return Object.assign(
    defaultAutomationConfig(),
    validConfigPatch(),
    {
      campaignName: '复制广告系列',
      adsetName: '复制广告组',
      adName: '复制广告'
    },
    overrides
  );
}

describe('validateConfig execution modes', () => {
  it('rejects copy methods outside the current API schema', () => {
    const config = defaultAutomationConfig();
    Object.assign(config, { copyInteractionMode: 'unsupported' });
    expect(validateConfig(config)).toContainEqual({
      field: 'copyInteractionMode', message: '请选择原帖或非原帖复制'
    });
  });
  it('requires target materials without requiring source recognition', () => {
    const config = defaultAutomationConfig();
    config.operationMode = 'create-ad';
    config.createAdApi.materials = [{ kind: 'image', id: '' }];
    const messages = validateConfig(config).map(error => error.message);
    expect(messages).toContain('请选择所有目标素材');
    expect(messages.some(message => message.includes('源广告'))).toBe(false);
  });

  it('rejects campaign budget for ad set copies', () => {
    const errors = validateConfig(buildCopyConfig({
      budgetLevel: 'campaign',
      sourceType: 'adset',
      accessToken: 'TOKEN'
    }));

    expect(errors).toContainEqual({
      field: 'budgetLevel',
      message: '复制广告组不支持广告系列预算，请改用广告组预算'
    });
  });

  it('rejects campaign budget in Meta API mode', () => {
    const errors = validateConfig(buildCopyConfig({
      budgetLevel: 'campaign',
      sourceType: 'campaign',
      accessToken: 'TOKEN',

    }));

    expect(errors).toContainEqual({
      field: 'budgetLevel',
      message: 'Meta API 复制不支持修改广告系列预算'
    });
  });

  it('treats a completely empty automatic rule template as unset', () => {
    const errors = validateConfig(buildCopyConfig({
      accessToken: 'TOKEN',
      createRules: true
    }));

    expect(errors.filter((error) => String(error.field).startsWith('ruleTemplate.'))).toEqual([]);
  });

  it('requires explicit automatic rule fields when a rule template has been started', () => {
    const errors = validateConfig(buildCopyConfig({
      accessToken: 'TOKEN',
      createRules: true,
      ruleTemplate: {
        ...defaultAutomationConfig().ruleTemplate,
        name: '暂停高花费广告'
      }
    }));

    expect(errors).toEqual(expect.arrayContaining([
      { field: 'ruleTemplate.applyLevel', message: '请选择规则应用对象' },
      { field: 'ruleTemplate.actionJson', message: '请选择规则操作' },
      { field: 'ruleTemplate.conditionsJson', message: '请至少添加一个规则条件' }
    ]));
    expect(errors).not.toContainEqual({ field: 'ruleTemplate.name', message: '请填写规则名称' });
  });

  it('rejects negative automatic rule condition values', () => {
    const errors = validateConfig(buildCopyConfig({
      accessToken: 'TOKEN',
      createRules: true,
      ruleTemplate: {
        ...defaultAutomationConfig().ruleTemplate,
        name: '测试',
        applyLevel: 'adset',
        conditionsJson: JSON.stringify({
          evaluation_type: 'SCHEDULE',
          filters: [
            { field: 'time_preset', operator: 'EQUAL', value: 'TODAY' },
            { field: 'spent', operator: 'GREATER_THAN', value: -1 }
          ]
        }),
        actionJson: JSON.stringify({ execution_type: 'PAUSE' })
      }
    }));

    expect(errors).toContainEqual({
      field: 'ruleTemplate.conditionsJson',
      message: '规则条件指标值不能为负数'
    });
  });

  it('does not require campaign, ad set, and ad names when copying a campaign (names are optional)', () => {
    const errors = validateConfig(buildCopyConfig({
      accessToken: 'TOKEN',
      campaignName: '',
      adsetName: '',
      adName: ''
    }));

    expect(errors.some((error) => error.field === 'campaignName')).toBe(false);
    expect(errors.some((error) => error.field === 'adsetName')).toBe(false);
    expect(errors.some((error) => error.field === 'adName')).toBe(false);
  });

  it('does not require ad set and ad names when copying an ad set (names are optional)', () => {
    const errors = validateConfig(buildCopyConfig({
      accessToken: 'TOKEN',
      sourceType: 'adset',
      campaignName: '',
      adsetName: '',
      adName: ''
    }));

    expect(errors.some((error) => error.field === 'adsetName')).toBe(false);
    expect(errors.some((error) => error.field === 'adName')).toBe(false);
    expect(errors.some((error) => error.field === 'campaignName')).toBe(false);
  });
});
