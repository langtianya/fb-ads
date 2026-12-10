import type { AutomationConfig } from '../../../shared/types.js';
import { FacebookAuthorizationPanel, type FacebookAuthorizationPanelProps } from '../../FacebookAuthorizationPanel.js';
import { SelectInput, TextInput } from '../../components/FormControls.js';
import { Section } from '../../components/Section.js';
import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';

const API_VERSION_OPTIONS = [{ label: 'v25.0', value: 'v25.0' }];

export function MetaMarketingApiSection({
  authorization,
  config,
  onConfigChange,
  extraContent,
  headerAction
}: {
  authorization: FacebookAuthorizationPanelProps;
  config: AutomationConfig;
  onConfigChange(patch: Partial<AutomationConfig>): void;
  extraContent?: ReactNode;
  headerAction?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Section title="Meta marketing API" headerAction={headerAction}>
      <FacebookAuthorizationPanel {...authorization} />
      {extraContent}
      <div className="two-col">
        <SelectInput
          label={t('settings.apiVersion')}
          value={config.apiVersion}
          options={API_VERSION_OPTIONS}
          onChange={(apiVersion) => onConfigChange({ apiVersion })}
        />
        <TextInput
          label={t('settings.pixelDataset')}
          value={config.pixelId}
          onChange={(pixelId) => onConfigChange({ pixelId })}
        />
      </div>
    </Section>
  );
}
