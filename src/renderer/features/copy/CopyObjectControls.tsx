import { useTranslation } from 'react-i18next';
import type { AutomationConfig, CopyInteractionMode, InitialStatus, SourceType } from '../../../shared/types.js';
import { CheckRow, NumberInput, SelectInput, TextInput } from '../../components/FormControls.js';
import { CopySourcePages } from './CopySourcePages.js';

export function CopyObjectControls({
  config,
  onSourceTypeChange,
  onInitialStatusChange,
  onCopyCountChange,
  onCopyInteractionModeChange,
  onNameChange,
  onCreativeEnhancementsChange
  ,onConfigChange
}: {
  config: AutomationConfig;
  onSourceTypeChange(value: SourceType): void;
  onInitialStatusChange(value: InitialStatus): void;
  onCopyCountChange(value: number): void;
  onCopyInteractionModeChange(value: CopyInteractionMode): void;
  onNameChange(patch: Pick<AutomationConfig, 'campaignName' | 'adsetName' | 'adName'>): void;
  onCreativeEnhancementsChange(value: boolean): void;
  onConfigChange?(patch: Partial<AutomationConfig>): void;
}) {
  const { t } = useTranslation();
  const creativeEnhancementsEnabled =
    config.enableRequiredCreativeEnhancements || config.enableAdvancedCreativeEnhancements;

  return (
    <div className="copy-object-controls">
      <div className="copy-object-primary-row">
        <SelectInput
          label={t('copy.level')}
          value={config.sourceType}
          options={[
            { label: t('copy.campaign'), value: 'campaign' },
            { label: t('copy.adset'), value: 'adset' }
          ]}
          onChange={(sourceType) => onSourceTypeChange(sourceType as SourceType)}
        />
        <SelectInput
          label={t('copy.initialStatus')}
          value={config.initialStatus}
          options={[
            { label: t('copy.original'), value: 'INHERITED_FROM_SOURCE' },
            { label: t('copy.paused'), value: 'PAUSED' },
            { label: t('copy.active'), value: 'ACTIVE' }
          ]}
          onChange={(initialStatus) => onInitialStatusChange(initialStatus as InitialStatus)}
        />
        <NumberInput label={t('copy.count')} value={config.copyCount} onChange={onCopyCountChange} />
      </div>
      <div className="copy-object-mode-row">
        <SelectInput
          label={t('copy.method')}
          value={config.copyInteractionMode}
          options={[
            { label: t('copy.originalPost'), value: 'original-post' },
            { label: t('copy.newPost'), value: 'non-original-post' }
          ]}
          onChange={(copyInteractionMode) => onCopyInteractionModeChange(copyInteractionMode as CopyInteractionMode)}
        />
        <CheckRow
          items={[
            {
              label: t('copy.enhancements'),
              checked: creativeEnhancementsEnabled,
              onChange: onCreativeEnhancementsChange
            }
          ]}
        />
      </div>
      <CopySourcePages config={config} />
      {config.sourceType === 'campaign' ? (
        <div className="copy-object-name-row">
          <TextInput
            label={t('copy.campaignName')}
            value={config.campaignName}
            onChange={(campaignName) =>
              onNameChange({
                campaignName,
                adsetName: config.adsetName,
                adName: config.adName
              })}
          />
        </div>
      ) : null}
      <div className="copy-object-name-row">
        <TextInput
          label={t('copy.adsetName')}
          value={config.adsetName}
          onChange={(adsetName) =>
            onNameChange({
              campaignName: config.campaignName,
              adsetName,
              adName: config.adName
            })}
        />
      </div>
      <div className="copy-object-name-row">
        <TextInput
          label={t('copy.adName')}
          value={config.adName}
          onChange={(adName) =>
            onNameChange({
              campaignName: config.campaignName,
              adsetName: config.adsetName,
              adName
            })}
        />
      </div>
    </div>
  );
}
