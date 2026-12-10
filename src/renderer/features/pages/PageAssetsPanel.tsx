import type {
  FacebookOAuthStatus,
  FacebookPageAsset,
  FacebookPageDetails
} from '../../../shared/types.js';
import { useTranslation } from 'react-i18next';
import type { PageDetailsQueryError, PageQueryError } from '../../hooks/usePages.js';

export function PageAssetsPanel({
  pages,
  pagesError,
  pagesLoaded,
  selectedPageId,
  pageDetails,
  pageDetailsError,
  pageDetailsLoadingPageId,
  facebookAuthorizationStatus,
  facebookUserId,
  facebookUserName,
  onSelectPage,
  onLoadPageDetails
}: {
  pages: FacebookPageAsset[];
  pagesError: PageQueryError | null;
  pagesLoaded: boolean;
  selectedPageId: string;
  pageDetails: FacebookPageDetails | null;
  pageDetailsError: PageDetailsQueryError | null;
  pageDetailsLoadingPageId: string;
  facebookAuthorizationStatus: FacebookOAuthStatus;
  facebookUserId: string;
  facebookUserName: string;
  onSelectPage(pageId: string): void;
  onLoadPageDetails(pageId: string): void;
}) {
  const { t } = useTranslation();
  const selectedPage = pages.find((page) => page.id === selectedPageId) ?? null;

  return (
    <section className="business-assets-panel" aria-label={t('pages.title')}>
      <header className="business-assets-head">
        <div>
          <h2>{t('pages.title')}</h2>
          <span>{t('pages.summary', { count: pages.length })}</span>
        </div>
        <div className="business-auth-summary page-auth-summary">
          <p>
            <span>{t('pages.facebookUser')}</span>
            <strong>{facebookUserName || t('auth.unknownUser')}</strong>
            {facebookUserId && <small>{t('pages.facebookUserId')}: {facebookUserId}</small>}
          </p>
          <p>
            <span>{t('pages.authorizationStatus')}</span>
            <strong>{formatAuthorizationStatus(facebookAuthorizationStatus, t)}</strong>
          </p>
          <p>
            <span>{t('pages.selectedPage')}</span>
            <strong>{selectedPage?.name || t('common.none')}</strong>
            {selectedPage && <small>{t('pages.pageId')}: {selectedPage.id}</small>}
          </p>
        </div>
      </header>

      <div className="business-assets-content">
        {pagesError ? (
          <div className="business-assets-error" role="alert">
            <strong>{pagesError.kind === 'network' ? pagesError.detail : t(`pages.error.${pagesError.kind}`)}</strong>
            {pagesError.kind !== 'network' && pagesError.detail && <small>{pagesError.detail}</small>}
          </div>
        ) : !pagesLoaded ? (
          <div className="business-assets-empty">{t('pages.notLoaded')}</div>
        ) : pages.length === 0 ? (
          <div className="business-assets-empty">{t('pages.empty')}</div>
        ) : (
          <div className="page-asset-list">
            {pages.map((page) => {
              const selected = page.id === selectedPageId;
              return (
                <article
                  key={page.id}
                  className={`page-asset-row${selected ? ' selected' : ''}`}
                >
                  <span className="page-asset-identity">
                    <strong>{page.name}</strong>
                    <small>{t('pages.pageId')}: {page.id}</small>
                  </span>
                  <span className="page-asset-tasks">
                    <small>{t('pages.managementTasks')}</small>
                    <strong>{page.tasks.length > 0 ? page.tasks.join(', ') : t('pages.noTasks')}</strong>
                  </span>
                  <span className="page-asset-access">
                    <small>{t('pages.accessStatus')}</small>
                    <strong>{t('pages.accessible')}</strong>
                  </span>
                  <span className="page-asset-actions">
                    <button
                      type="button"
                      className="page-select-action"
                      aria-pressed={selected}
                      onClick={() => onSelectPage(page.id)}
                    >
                      {selected ? t('pages.selected') : t('pages.select')}
                    </button>
                    <button
                      type="button"
                      className="page-details-action"
                      disabled={Boolean(pageDetailsLoadingPageId)}
                      onClick={() => onLoadPageDetails(page.id)}
                    >
                      {pageDetailsLoadingPageId === page.id
                        ? t('pages.detailsLoading')
                        : t('pages.loadDetails')}
                    </button>
                  </span>
                </article>
              );
            })}
          </div>
        )}

        {pageDetailsError && (
          <div className="business-assets-error page-details-error" role="alert">
            <strong>{pageDetailsError.kind === 'network' ? pageDetailsError.detail : t(`pages.detailsError.${pageDetailsError.kind}`)}</strong>
            {pageDetailsError.kind !== 'network' && pageDetailsError.detail && <small>{pageDetailsError.detail}</small>}
          </div>
        )}

        {pageDetails && (
          <section className="page-details-card" aria-label={t('pages.detailsTitle')}>
            <div className="page-details-heading">
              {pageDetails.pictureUrl ? (
                <img src={pageDetails.pictureUrl} alt={t('pages.pictureAlt', { name: pageDetails.name })} />
              ) : (
                <div className="page-details-picture-placeholder">{t('pages.noPicture')}</div>
              )}
              <div>
                <span>{t('pages.detailsTitle')}</span>
                <h3>{pageDetails.name}</h3>
                <strong>{t('pages.readOnly')}</strong>
              </div>
            </div>
            <dl className="page-details-fields">
              <div>
                <dt>{t('pages.pageId')}</dt>
                <dd>{pageDetails.id}</dd>
              </div>
              <div>
                <dt>{t('pages.category')}</dt>
                <dd>{pageDetails.category || t('pages.notProvided')}</dd>
              </div>
              <div>
                <dt>{t('pages.facebookLink')}</dt>
                <dd>{pageDetails.link || t('pages.notProvided')}</dd>
              </div>
            </dl>
          </section>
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
