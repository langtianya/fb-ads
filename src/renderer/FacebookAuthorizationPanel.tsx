import type { AuthorizationMode, FacebookOAuthStatus } from '../shared/types.js';
import { formatFacebookAuthStatusText } from './facebookAuthorizationUi.js';
import { useTranslation } from 'react-i18next';

export interface FacebookAuthorizationPanelProps {
  authorizationMode: AuthorizationMode;
  accessToken: string;
  serverOAuthConfigured: boolean;
  serverOAuthAuthorizationUrl: string;
  serverOAuthWaiting: boolean;
  appConfigured: boolean;
  appError: string;
  status: FacebookOAuthStatus;
  facebookUserName: string;
  expiresAt: string;
  busy: boolean;
  onSelectMode(mode: AuthorizationMode): void;
  onAccessTokenChange(accessToken: string): void;
  onSaveAccessToken(): void;
  onLogin(): void;
  onServerLogin(): void;
  onCopyServerOAuthAuthorizationUrl(): void;
  onRefresh(): void;
  onLogout(): void;
  onListPermissions(): void;
  onListBusinesses(): void;
  onListPages(): void;
}

export function FacebookAuthorizationPanel({
  authorizationMode,
  accessToken,
  serverOAuthConfigured,
  serverOAuthAuthorizationUrl,
  serverOAuthWaiting,
  appConfigured,
  appError,
  status,
  facebookUserName,
  expiresAt,
  busy,
  onSelectMode,
  onAccessTokenChange,
  onSaveAccessToken,
  onLogin,
  onServerLogin,
  onCopyServerOAuthAuthorizationUrl,
  onRefresh,
  onLogout,
  onListPermissions,
  onListBusinesses,
  onListPages
}: FacebookAuthorizationPanelProps) {
  const { t } = useTranslation();
  const connected = status !== 'disconnected';
  const appActionDisabled = busy || !appConfigured;
  const serverActionDisabled = busy || !serverOAuthConfigured;

  return (
    <section className="facebook-authorization-card">
      <div className="auth-mode-selector">
        <span>{t('auth.method')}</span>
        <div className="segmented auth-mode-tabs">
          <button
            type="button"
            className={authorizationMode === 'facebook-server' ? 'selected' : ''}
            onClick={() => onSelectMode('facebook-server')}
          >
            {t('auth.web')}
          </button>
          <button
            type="button"
            className={authorizationMode === 'facebook-device' ? 'selected' : ''}
            onClick={() => onSelectMode('facebook-device')}
          >
            {t('auth.device')}
          </button>
          <button
            type="button"
            className={authorizationMode === 'access-token' ? 'selected' : ''}
            onClick={() => onSelectMode('access-token')}
          >
            Access Token
          </button>
        </div>
      </div>

      {authorizationMode === 'facebook-device' ? (
        <>
          <FacebookAuthorizationSummary
            connected={connected}
            facebookUserName={facebookUserName}
            status={status}
            expiresAt={expiresAt}
          />

          {!appConfigured && (
            <p className="facebook-authorization-error">{appError || t('auth.appNotConfigured')}</p>
          )}

          <FacebookAuthorizationActions
            connected={connected}
            busy={busy}
            disabled={appActionDisabled}
            loginLabel={t('auth.useDevice')}
            reloginLabel={t('auth.reconnect')}
            onLogin={onLogin}
            onRefresh={onRefresh}
            onLogout={onLogout}
          />
        </>
      ) : authorizationMode === 'facebook-server' ? (
        <>
          <FacebookAuthorizationSummary
            connected={connected}
            facebookUserName={facebookUserName}
            status={status}
            expiresAt={expiresAt}
          />

          {!serverOAuthConfigured && (
            <p className="facebook-authorization-error">{t('auth.serverNotConfigured')}</p>
          )}

          {serverOAuthAuthorizationUrl && (
            <div className="server-oauth-link-panel">
              <p className="facebook-authorization-hint">
                {t('auth.linkHelp')}
              </p>
              <div className="facebook-authorization-actions">
                <button type="button" onClick={onCopyServerOAuthAuthorizationUrl} disabled={busy}>
                  {t('auth.copyLink')}
                </button>
                {serverOAuthWaiting && (
                  <span className="facebook-authorization-status">{t('auth.waiting')}</span>
                )}
              </div>
            </div>
          )}

          <FacebookAuthorizationActions
            connected={connected}
            busy={busy}
            disabled={serverActionDisabled}
            loginLabel={t('auth.generateLink')}
            reloginLabel={t('auth.regenerate')}
            onLogin={onServerLogin}
            onRefresh={onRefresh}
            onLogout={onLogout}
          />
        </>
      ) : (
        <div className="auth-method">
          <label className="field">
            <span>Access Token</span>
            <input
              type="text"
              value={accessToken}
              onChange={(event) => onAccessTokenChange(event.target.value)}
            />
          </label>
          <div className="facebook-authorization-actions">
            <button type="button" onClick={onSaveAccessToken} disabled={busy}>
              {t('auth.saveToken')}
            </button>
            <span className="facebook-authorization-status">
              {t('auth.status')}：{accessToken.trim() ? 'Access Token' : t('auth.notConnected')}
            </span>
          </div>
        </div>
      )}

      {authorizationMode !== 'access-token' && (
        <>
          {status === 'permission-missing' && (
            <p className="facebook-authorization-error">{t('auth.requiredPermissionsMissing')}</p>
          )}
          <div className="facebook-authorization-actions business-query-actions">
            <button
              type="button"
              onClick={onListPermissions}
              disabled={busy || status === 'disconnected' || status === 'expired'}
            >
              {busy ? t('permissions.loading') : t('permissions.load')}
            </button>
            <button type="button" onClick={onListBusinesses} disabled={busy || status !== 'connected'}>
              {busy ? t('businesses.loading') : t('businesses.load')}
            </button>
            <button type="button" onClick={onListPages} disabled={busy || status !== 'connected'}>
              {busy ? t('pages.loading') : t('pages.load')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function FacebookAuthorizationSummary({
  connected,
  facebookUserName,
  status,
  expiresAt
}: {
  connected: boolean;
  facebookUserName: string;
  status: FacebookOAuthStatus;
  expiresAt: string;
}) {
  const { t, i18n } = useTranslation();
  const statusText = i18n.resolvedLanguage === 'en-US'
    ? status === 'connected' ? t('auth.connected') : status === 'permission-missing' ? t('auth.insufficient') : status === 'expired' ? t('auth.expired') : t('auth.notConnected')
    : formatFacebookAuthStatusText(status, expiresAt);
  return (
    <div className="facebook-authorization-summary">
      {connected && (
        <span className="facebook-authorization-user">
          {t('auth.user')}：{facebookUserName || t('auth.unknownUser')}
        </span>
      )}
      <span className="facebook-authorization-status">
        {statusText}
      </span>
    </div>
  );
}

function FacebookAuthorizationActions({
  connected,
  busy,
  disabled,
  loginLabel,
  reloginLabel,
  onLogin,
  onRefresh,
  onLogout
}: {
  connected: boolean;
  busy: boolean;
  disabled: boolean;
  loginLabel: string;
  reloginLabel: string;
  onLogin(): void;
  onRefresh(): void;
  onLogout(): void;
}) {
  const { t } = useTranslation();
  return (
    <div className="facebook-authorization-actions">
      {!connected ? (
        <button type="button" onClick={onLogin} disabled={disabled}>
          {loginLabel}
        </button>
      ) : (
        <>
          <button type="button" onClick={onRefresh} disabled={disabled}>
            {t('auth.refresh')}
          </button>
          <button type="button" onClick={onLogin} disabled={disabled}>
            {reloginLabel}
          </button>
          <button className="danger-action-button" type="button" onClick={onLogout} disabled={busy}>
            {t('auth.disconnect')}
          </button>
        </>
      )}
    </div>
  );
}
