import { formatObjectLevelLabel } from '../../../shared/displayLabels.js';
import type { AdAccountOption } from '../../../shared/types.js';
import { useTranslation } from 'react-i18next';

export function AccountSummaryPanel({
  accounts,
  selectedIds,
  loadingAccountId = ''
}: {
  accounts: AdAccountOption[];
  selectedIds: string[];
  loadingAccountId?: string;
}) {
  const { t, i18n } = useTranslation();
  if (accounts.length === 0) {
    return null;
  }

  const selectedSet = new Set(selectedIds);

  return (
    <section className="account-summary-panel" aria-label={t('accounts.title')}>
      <div className="account-summary-head">
        <h2>{t('accounts.title')}</h2>
        <span>{t('accounts.summary', { total: accounts.length, selected: selectedIds.length })}</span>
      </div>
      <div className="account-summary-list">
        {accounts.map((account) => {
          const selected = selectedSet.has(account.id);
          const loaded = account.campaignCount !== undefined && account.adsetCount !== undefined && account.adCount !== undefined;
          const loading = loadingAccountId === account.id;
          return (
            <div key={account.id} className={`account-summary-row${selected ? ' selected' : ''}`}>
              <div className="account-summary-main">
                <strong>{account.name || account.id}</strong>
                <small>{account.id}</small>
                <div className="account-summary-meta">
                  {selected && <span className="account-summary-selection">{t('common.selected')}</span>}
                  <span className={`account-summary-load-status${loading ? ' loading' : loaded ? ' loaded' : ' pending'}`}>
                    {loading ? t('accounts.summaryLoading') : loaded ? t('accounts.summaryLoaded') : t('accounts.summaryPending')}
                  </span>
                </div>
              </div>
              <div className="account-summary-counts">
                <AccountSummaryCount label={formatObjectLevelLabel('campaign')} count={account.campaignCount} />
                <AccountSummaryCount label={formatObjectLevelLabel('adset')} count={account.adsetCount} />
                <AccountSummaryCount label={formatObjectLevelLabel('ad')} count={account.adCount} />
              </div>
              {loaded ? (
                <div className="account-summary-objects">
                  <AccountObjectNames label={formatObjectLevelLabel('campaign')} names={account.campaignNames} noneLabel={t('common.none')} separator={i18n.resolvedLanguage === 'en-US' ? ', ' : '、'} />
                  <AccountObjectNames label={formatObjectLevelLabel('adset')} names={account.adsetNames} noneLabel={t('common.none')} separator={i18n.resolvedLanguage === 'en-US' ? ', ' : '、'} />
                  <AccountObjectNames label={formatObjectLevelLabel('ad')} names={account.adNames} noneLabel={t('common.none')} separator={i18n.resolvedLanguage === 'en-US' ? ', ' : '、'} />
                </div>
              ) : (
                <div className={`account-summary-empty${loading ? ' loading' : ''}`}>
                  <strong>{loading ? t('accounts.loadingSummary') : t('accounts.summaryPendingTitle')}</strong>
                  <span>{loading ? t('accounts.summaryLoadingHint') : t('accounts.summaryPendingHint')}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function AccountSummaryCount({ label, count }: { label: string; count: number | undefined }) {
  return (
    <span>
      {label} <strong className={count === undefined ? 'pending' : ''}>{count ?? '—'}</strong>
    </span>
  );
}

function AccountObjectNames({ label, names, noneLabel, separator }: { label: string; names: string[] | undefined; noneLabel: string; separator: string }) {
  const text = names && names.length > 0 ? names.join(separator) : noneLabel;
  return (
    <p>
      <strong>{label}</strong>
      <span>{text}</span>
    </p>
  );
}
