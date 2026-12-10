import type { AutomationConfig, FacebookOAuthResult, FacebookOAuthStatus } from '../shared/types.js';

type FacebookAuthorizationPatch = Pick<
  AutomationConfig,
  'accessToken' | 'accessTokenExpiresAt' | 'facebookUserId' | 'facebookUserName'
>;

export const FACEBOOK_AUTO_REFRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function shouldAutoRefreshFacebookAuthorization(
  accessToken: string,
  expiresAt: string,
  now = Date.now()
): boolean {
  const expiryTimestamp = Date.parse(expiresAt);
  return Boolean(
    accessToken.trim()
      && Number.isFinite(expiryTimestamp)
      && expiryTimestamp > now
      && expiryTimestamp - now <= FACEBOOK_AUTO_REFRESH_WINDOW_MS
  );
}

export function resolveFacebookAuthStatus(
  accessToken: string,
  expiresAt: string,
  oauthStatus: FacebookOAuthStatus,
  now = Date.now()
): FacebookOAuthStatus {
  const hasAccessToken = Boolean(accessToken.trim());
  const expiryTimestamp = Date.parse(expiresAt);

  if (!hasAccessToken) {
    return 'disconnected';
  }
  if (hasAccessToken && Number.isFinite(expiryTimestamp) && expiryTimestamp <= now) {
    return 'expired';
  }
  if (hasAccessToken && oauthStatus === 'disconnected') {
    return 'connected';
  }
  return oauthStatus;
}

export function buildFacebookAuthorizationPatch(
  result: FacebookOAuthResult
): FacebookAuthorizationPatch | null {
  if (!result.success) {
    return null;
  }

  return {
    accessToken: result.accessToken ?? '',
    accessTokenExpiresAt: result.expiresAt ?? '',
    facebookUserId: result.facebookUserId ?? '',
    facebookUserName: result.facebookUserName ?? ''
  };
}

export function clearFacebookAuthorizationPatch(): FacebookAuthorizationPatch {
  return {
    accessToken: '',
    accessTokenExpiresAt: '',
    facebookUserId: '',
    facebookUserName: ''
  };
}

export function formatFacebookAuthStatusText(
  status: FacebookOAuthStatus,
  expiresAt: string
): string {
  const baseText = `授权状态：${formatFacebookAuthStatusLabel(status)}`;
  const expiryText = formatFacebookTokenExpiry(expiresAt);
  if (!expiryText || status === 'disconnected') {
    return baseText;
  }
  return `${baseText}｜过期时间：${expiryText}`;
}

export function formatFacebookTokenExpiry(expiresAt: string): string {
  const timestamp = Date.parse(expiresAt);
  if (!Number.isFinite(timestamp)) {
    return '';
  }

  const beijingDate = new Date(timestamp + 8 * 60 * 60 * 1000);
  const date = [
    beijingDate.getUTCFullYear(),
    padDatePart(beijingDate.getUTCMonth() + 1),
    padDatePart(beijingDate.getUTCDate())
  ].join('-');
  const time = [
    padDatePart(beijingDate.getUTCHours()),
    padDatePart(beijingDate.getUTCMinutes()),
    padDatePart(beijingDate.getUTCSeconds())
  ].join(':');
  return `${date} ${time}`;
}

function formatFacebookAuthStatusLabel(status: FacebookOAuthStatus): string {
  if (status === 'connected') {
    return '已连接';
  }
  if (status === 'permission-missing') {
    return '权限不足';
  }
  if (status === 'expired') {
    return 'Token 已过期';
  }
  return '未连接';
}

function padDatePart(value: number): string {
  return value.toString().padStart(2, '0');
}
