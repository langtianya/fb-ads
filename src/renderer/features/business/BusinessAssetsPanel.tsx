import type { BusinessPortfolio, FacebookOAuthStatus } from '../../../shared/types.js';
import { useTranslation } from 'react-i18next';
import type { BusinessQueryError } from '../../hooks/useBusinesses.js';

export function BusinessAssetsPanel({
  businesses,
  businessesError,
  businessesLoaded,
  facebookAuthorizationStatus,
  facebookUserId,
  facebookUserName
}: {
  businesses: BusinessPortfolio[];
  businessesError: BusinessQueryError | null;
  businessesLoaded: boolean;
  facebookAuthorizationStatus: FacebookOAuthStatus;
  facebookUserId: string;
  facebookUserName: string;
}) {
  const { t } = useTranslation();
  const accountCount = businesses.reduce((total, business) => total + business.adAccounts.length, 0);

  return (
    <section className="business-assets-panel" aria-label={t('businesses.title')}>
      <header className="business-assets-head">
        <div>
          <h2>{t('businesses.title')}</h2>
          <span>{t('businesses.summary', { businesses: businesses.length, accounts: accountCount })}</span>
        </div>
        <div className="business-auth-summary">
          <p>
            <span>{t('businesses.facebookUser')}</span>
            <strong>{facebookUserName || t('auth.unknownUser')}</strong>
            {facebookUserId && <small>{t('businesses.facebookUserId')}: {facebookUserId}</small>}
          </p>
          <p>
            <span>{t('businesses.authorizationStatus')}</span>
            <strong>{formatAuthorizationStatus(facebookAuthorizationStatus, t)}</strong>
          </p>
        </div>
      </header>

      <div className="business-assets-content">
        {businessesError ? (
          <div className="business-assets-error" role="alert">
            <strong>{t(`businesses.error.${businessesError.kind}`)}</strong>
            {businessesError.detail && <small>{businessesError.detail}</small>}
          </div>
        ) : !businessesLoaded ? (
          <div className="business-assets-empty">{t('businesses.notLoaded')}</div>
        ) : businesses.length === 0 ? (
          <div className="business-assets-empty">{t('businesses.empty')}</div>
        ) : (
          <div className="business-card-list">
            {businesses.map((business) => (
              <article key={business.id} className="business-card">
                <div className="business-card-head">
                  <div>
                    <strong>{business.name}</strong>
                    <small>{t('businesses.businessId')}: {business.id}</small>
                  </div>
                  <span>{t('businesses.verificationStatus')}: {business.verificationStatus || t('common.unknown')}</span>
                </div>
                <div className="business-account-list">
                  {business.adAccounts.length === 0 ? (
                    <div className="business-no-accounts">{t('businesses.noAccounts')}</div>
                  ) : business.adAccounts.map((account) => (
                    <div key={`${account.relationship}-${account.id}`} className="business-account-row">
                      <div>
                        <strong>{account.name}</strong>
                        <small>{t('businesses.accountId')}: {account.id}</small>
                      </div>
                      <span className={`business-relationship ${account.relationship}`}>
                        {t(`businesses.relationship.${account.relationship}`)}
                      </span>
                      <span className="business-account-status">
                        {t('businesses.accountStatus')}: {formatAccountStatus(account.accountStatus, t)}
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function formatAuthorizationStatus(status: FacebookOAuthStatus, t: (key: string) => string): string {
  if (status === 'connected') return t('auth.connected');
  if (status === 'permission-missing') return t('auth.insufficient');
  if (status === 'expired') return t('auth.expired');
  return t('auth.notConnected');
}

function formatAccountStatus(status: number | null, t: (key: string) => string): string {
  const keyByStatus: Record<number, string> = {
    1: 'active',
    2: 'disabled',
    3: 'unsettled',
    7: 'pendingRiskReview',
    8: 'pendingSettlement',
    9: 'gracePeriod',
    100: 'pendingClosure',
    101: 'closed'
  };
  if (status === null) {
    return t('common.unknown');
  }
  const key = keyByStatus[status];
  return `${key ? t(`businesses.accountStatuses.${key}`) : t('common.unknown')} (${status})`;
}
