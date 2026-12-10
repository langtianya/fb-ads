import type { AdAccountOption } from '../../../shared/types.js';
import { useTranslation } from 'react-i18next';

export function MetaApiAccountPicker({
  accounts,
  selectedIds,
  onQuery,
  onToggle,
  onSelectAll,
  onInvertSelection,
  onSelectExcelAccounts,
  hasExcelAccounts,
  excelAccountsOnly = false,
  busy
}: {
  accounts: AdAccountOption[];
  selectedIds: string[];
  onQuery(): void;
  onToggle(accountId: string, checked: boolean): void;
  onSelectAll(): void;
  onInvertSelection(): void;
  onSelectExcelAccounts?(): void;
  hasExcelAccounts?: boolean;
  excelAccountsOnly?: boolean;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const accountActionsLocked = busy;
  return (
    <div className="account-picker">
      <div className="account-picker-head">
        <span>{t('accounts.title')}</span>
        <div>
          <button type="button" onClick={onQuery} disabled={accountActionsLocked}>{t('accounts.query')}</button>
          <button type="button" onClick={onSelectAll} disabled={accountActionsLocked || accounts.length === 0}>{t('accounts.selectAll')}</button>
          <button type="button" onClick={onInvertSelection} disabled={accountActionsLocked || accounts.length === 0}>{t('accounts.invertSelection')}</button>
          {hasExcelAccounts && <button type="button" aria-pressed={excelAccountsOnly} onClick={onSelectExcelAccounts} disabled={accountActionsLocked}>
            {t('accounts.selectExcel')}
          </button>}
        </div>
      </div>
      <div className="account-list">
        {accounts.map((account) => (
          <label key={account.id} className="account-option">
            <input
              type="checkbox"
              checked={selectedIds.includes(account.id)}
              disabled={accountActionsLocked}
              onChange={(event) => onToggle(account.id, event.target.checked)}
            />
            <span>{formatAdAccountPickerLabel(account, t('common.status'))}</span>
          </label>
        ))}
      </div>
      <span className="account-picker-foot">{t('accounts.selected', { count: selectedIds.length })}</span>
    </div>
  );
}

export function normalizeManualAdAccountId(value: string): string {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return '';
  }

  return `act_${trimmed}`;
}

export function formatAdAccountPickerLabel(account: AdAccountOption, statusLabel = '状态'): string {
  const status = account.account_status === undefined || account.account_status === 1 ? '' : ` / ${statusLabel} ${account.account_status}`;
  return `${account.name || account.id} / ${account.id}${status}`;
}
