import type { ConfigProfile } from '../../../shared/types.js';
import { SelectInput } from '../../components/FormControls.js';
import { Section } from '../../components/Section.js';

import { useTranslation } from 'react-i18next';

export function ExecutionModeSection({
  profiles,
  selectedProfileId,
  onProfileChange,
  onProfileSave
}: {
  profiles: ConfigProfile[];
  selectedProfileId: string;
  onProfileChange(profileId: string): void;
  onProfileSave(): void;
}) {
  const { t } = useTranslation();

  return (
    <Section title={t('settings.executionChannel')}>
      <p className="section-note">
        {t('settings.metaApiChannelNote')}
      </p>
      <div className="profile-row">
        <SelectInput
          label={t('settings.profile')}
          value={selectedProfileId}
          options={[
            { label: t('settings.chooseProfile'), value: '' },
            ...profiles.map((profile) => ({ label: profile.name, value: profile.id }))
          ]}
          onChange={onProfileChange}
        />
        <button type="button" className="profile-save" onClick={onProfileSave}>
          {t('common.save')}
        </button>
      </div>
    </Section>
  );
}
