import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const budgetSectionSource = readFileSync(new URL('../src/renderer/features/settings/BudgetScheduleSection.tsx', import.meta.url), 'utf8');
const stylesSource = readFileSync(new URL('../src/renderer/styles/forms.css', import.meta.url), 'utf8');

describe('budget schedule UI', () => {
  it('no longer exposes currency country or timezone controls', () => {
    expect(budgetSectionSource).not.toMatch(/label="币种"/);
    expect(budgetSectionSource).not.toMatch(/label="国家"/);
    expect(budgetSectionSource).not.toMatch(/label="地区"/);
    expect(budgetSectionSource).not.toMatch(/label="时区"/);
    expect(budgetSectionSource).not.toMatch(/<th>国家<\/th>/);
    expect(budgetSectionSource).not.toMatch(/task\.currency/);
    expect(budgetSectionSource).toMatch(/<Section title=\{t\('settings\.budgetSchedule'\)\}>/);
  });

  it('uses dedicated aligned layout classes', () => {
    expect(budgetSectionSource).toMatch(/className="budget-schedule-grid"/);
    expect(budgetSectionSource).toMatch(/className="budget-schedule-start"/);
    expect(stylesSource).toMatch(/\.budget-schedule-grid/);
    expect(stylesSource).toMatch(/\.budget-schedule-start/);
  });
});
