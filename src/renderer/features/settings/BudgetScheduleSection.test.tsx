import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../../shared/defaultConfig.js';
import { BudgetScheduleSection } from './BudgetScheduleSection.js';

describe('BudgetScheduleSection', () => {
  it('renders budget level and amount separately', () => {
    const html = renderToStaticMarkup(
      <BudgetScheduleSection config={defaultAutomationConfig()} onConfigChange={() => undefined} />
    );

    expect(html).toContain('预算');
    expect(html).toContain('金额');
    expect(html).toContain('广告组预算');
    expect(html).toContain('广告系列预算');
    expect(html).toContain('budget-schedule-budget');
  });

  it('disables campaign budget for ad set copies', () => {
    const config = { ...defaultAutomationConfig(), sourceType: 'adset' as const, budgetLevel: 'adset' as const };
    const html = renderToStaticMarkup(
      <BudgetScheduleSection config={config} onConfigChange={() => undefined} />
    );

    expect(html).toContain('<option value="campaign" disabled="">广告系列预算</option>');
  });

  it('allows campaign budget while creating ads', () => {
    const config = {
      ...defaultAutomationConfig(),
      operationMode: 'create-ad' as const,
      sourceType: 'adset' as const
    };
    const html = renderToStaticMarkup(
      <BudgetScheduleSection config={config} onConfigChange={() => undefined} />
    );

    expect(html).toContain('<option value="campaign" selected="">广告系列预算</option>');
  });
});
