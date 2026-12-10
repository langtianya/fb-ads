import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('CreateAdControls source material display', () => {
  it('renders CTA as an enum-backed selector instead of a free-text field', () => {
    const source = readFileSync(new URL('./CreateAdControls.tsx', import.meta.url), 'utf8');

    expect(source).toContain('ADS_MANAGER_CALL_TO_ACTION_DEFINITIONS');
    expect(source).toContain("label={t('createAd.callToAction')}");
    expect(source).toContain('value={config.createAdCallToAction}');
    expect(source).toContain('onConfigChange({ createAdCallToAction })');
    expect(source).toContain("{ label: '', value: '' }");
    expect(source).not.toContain('<TextInput\n          label="行动号召"');
  });

  it('renders suggested audience as a single fieldset with "建议受众" label containing age and gender sub-groups', () => {
    const source = readFileSync(new URL('./CreateAdControls.tsx', import.meta.url), 'utf8');

    // 外层框：左上角"建议受众"
    expect(source).toContain('audience-fieldset');
    expect(source).toContain("audience-fieldset-label\">{t('createAd.suggestedAudience')}</span>");

    // 年龄子组：纯文字标签 + 两个并排 SelectInput（无 ⓘ 图标）
    expect(source).toContain('ADS_MANAGER_SUGGESTED_AUDIENCE_MIN_AGES');
    expect(source).toContain('ADS_MANAGER_SUGGESTED_AUDIENCE_MAX_AGES');
    expect(source).toContain('audience-group');
    expect(source).toContain('audience-group-label');
    // 年龄文字在 audience-group-label 内
    expect(source).toMatch(/audience-group-label[\s\S]*?createAd\.age/);
    expect(source).toContain('audience-age-row');
    expect(source).not.toContain('audience-label-info');
    // 不再有独立分栏 header
    expect(source).not.toContain('audience-section-header');

    // 性别子组：纯文字标签（不折叠）+ radio 按钮
    expect(source).toContain('ADS_MANAGER_SUGGESTED_AUDIENCE_GENDERS');
    expect(source).toContain('audience-gender-options');
    expect(source).toContain('audience-gender-radio');
    expect(source).toContain('type="radio"');
    expect(source).toContain('name="suggested-audience-gender"');
    expect(source).toContain("value === 'women' ? '女性' : '无'");
    // 性别不再可折叠：无 chevron / 折叠按钮
    expect(source).not.toContain('audience-chevron');
    expect(source).not.toContain('audience-group-toggle');
    expect(source).not.toContain('setGenderExpanded');

    expect(source).toContain("t('createAd.detailedTargeting')");
    expect(source).toContain('CreateAdDetailedTargetingInput');
    expect(source).toContain('createAdSuggestedAudienceDetailedTargeting');
    expect(source).toContain('defaultValue={formatCreateAdSuggestedAudienceDetailedTargeting(values)}');
    expect(source).not.toContain("values.map((value) => value.name).join('、')");
  });
});
