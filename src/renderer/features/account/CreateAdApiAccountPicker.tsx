import type { AdAccountOption, CreateAdApiConfig } from '../../../shared/types.js';
import { SelectInput } from '../../components/FormControls.js';
import { useTranslation } from 'react-i18next';

export function CreateAdApiAccountPicker({
  accounts,
  value,
  busy,
  onQuery,
  onChange
}: {
  accounts: AdAccountOption[];
  value: CreateAdApiConfig;
  busy: boolean;
  onQuery(): void;
  onChange(value: CreateAdApiConfig): void;
}) {
  const { t } = useTranslation();
  const options = [
    { label: t('copy.targetAccount'), value: '' },
    ...accounts.map((account) => ({
      label: `${account.name || account.id} / ${account.id}`,
      value: account.id
    }))
  ];

  return (
    <div className="account-picker create-ad-api-account-picker">
      <div className="account-picker-head">
        <span>{t('accounts.title')}</span>
        <div>
          <button type="button" onClick={onQuery} disabled={busy}>
            {t('accounts.query')}
          </button>
        </div>
      </div>
      <div className="create-ad-api-account-fields">
        <SelectInput
          label={t('copy.targetAccount')}
          value={value.targetAccountId}
          options={options}
          disabled={busy}
          onChange={(targetAccountId) => onChange({
            ...value,
            targetAccountId,
            targetPixelId: '',
            materials: []
          })}
        />
      </div>
    </div>
  );
}
