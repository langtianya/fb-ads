import type { AutomationConfig, BudgetLevel } from '../../../shared/types.js';
import { NumberInput, SelectInput, TextInput } from '../../components/FormControls.js';
import { Section } from '../../components/Section.js';
import { useTranslation } from 'react-i18next';

export function BudgetScheduleSection({
  config,
  onConfigChange
}: {
  config: AutomationConfig;
  onConfigChange(patch: Partial<AutomationConfig>): void;
}) {
  const { t } = useTranslation();
  return (
    <Section title={t('settings.budgetSchedule')}>
      <div className="budget-schedule-grid">
        <div className="budget-schedule-budget">
          <SelectInput
            label={t('settings.budget')}
            value={config.budgetLevel}
            options={[
              { label: t('settings.adsetBudget'), value: 'adset' },
              {
                label: t('settings.campaignBudget'),
                value: 'campaign',
                disabled: config.operationMode === 'copy' && config.sourceType === 'adset'
              }
            ]}
            onChange={(budgetLevel) => onConfigChange({ budgetLevel: budgetLevel as BudgetLevel })}
          />
          <NumberInput label={config.operationMode === 'create-ad' ? `${t('settings.amount')} (${config.currency || '—'})` : t('settings.amount')} value={config.budget} onChange={(budget) => onConfigChange({ budget })} />
        </div>
        <div className="budget-schedule-start">
          <TextInput
            label={t('settings.startTime')}
            type="datetime-local"
            value={config.startTime}
            onChange={(startTime) => onConfigChange({ startTime })}
          />
          <TextInput
            label={t('settings.timezone')}
            value={config.timezone}
            onChange={() => undefined}
            readOnly
          />
        </div>
      </div>
    </Section>
  );
}
