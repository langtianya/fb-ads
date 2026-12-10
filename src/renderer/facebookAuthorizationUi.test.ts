import { describe, expect, it } from 'vitest';
import type { FacebookOAuthResult } from '../shared/types.js';
import {
  buildFacebookAuthorizationPatch,
  clearFacebookAuthorizationPatch,
  formatFacebookAuthStatusText,
  resolveFacebookAuthStatus,
  shouldAutoRefreshFacebookAuthorization
} from './facebookAuthorizationUi.js';

describe('Facebook authorization UI logic', () => {
  it('does not reuse the previous user status without a token', () => {
    expect(resolveFacebookAuthStatus('', '', 'connected')).toBe('disconnected');
    expect(resolveFacebookAuthStatus('  ', '', 'expired')).toBe('disconnected');
    expect(resolveFacebookAuthStatus('', '', 'permission-missing')).toBe('disconnected');
  });

  it('requests automatic refresh only when a token is unexpired and expires within seven days', () => {
    const now = Date.parse('2026-06-15T00:00:00.000Z');

    expect(
      shouldAutoRefreshFacebookAuthorization('token', '2026-06-21T00:00:00.000Z', now)
    ).toBe(true);
    expect(
      shouldAutoRefreshFacebookAuthorization('token', '2026-06-22T00:00:00.000Z', now)
    ).toBe(true);
    expect(
      shouldAutoRefreshFacebookAuthorization('token', '2026-06-23T00:00:00.000Z', now)
    ).toBe(false);
    expect(
      shouldAutoRefreshFacebookAuthorization('token', '2026-06-15T00:00:00.000Z', now)
    ).toBe(false);
    expect(
      shouldAutoRefreshFacebookAuthorization('token', '2026-06-14T00:00:00.000Z', now)
    ).toBe(false);
    expect(shouldAutoRefreshFacebookAuthorization('', '', now)).toBe(false);
    expect(shouldAutoRefreshFacebookAuthorization('token', 'not-a-date', now)).toBe(false);
  });

  it('marks an expired token as expired', () => {
    expect(
      resolveFacebookAuthStatus(
        'token',
        '2026-06-14T00:00:00.000Z',
        'connected',
        Date.parse('2026-06-15T00:00:00.000Z')
      )
    ).toBe('expired');
  });

  it('treats a stored unexpired token as connected', () => {
    expect(
      resolveFacebookAuthStatus(
        'token',
        '2026-06-16T00:00:00.000Z',
        'disconnected',
        Date.parse('2026-06-15T00:00:00.000Z')
      )
    ).toBe('connected');
  });

  it('builds a config patch only from a successful authorization result', () => {
    const successResult: FacebookOAuthResult = {
      success: true,
      status: 'connected',
      accessToken: 'long-token',
      expiresAt: '2026-08-11T06:48:49.349Z',
      facebookUserId: 'user-1',
      facebookUserName: 'Ada Account'
    };

    expect(buildFacebookAuthorizationPatch(successResult)).toEqual({
      accessToken: 'long-token',
      accessTokenExpiresAt: '2026-08-11T06:48:49.349Z',
      facebookUserId: 'user-1',
      facebookUserName: 'Ada Account'
    });
    expect(
      buildFacebookAuthorizationPatch({
        success: false,
        status: 'permission-missing',
        error: 'missing permissions'
      })
    ).toBeNull();
  });

  it('builds a patch that clears the local authorization', () => {
    expect(clearFacebookAuthorizationPatch()).toEqual({
      accessToken: '',
      accessTokenExpiresAt: '',
      facebookUserId: '',
      facebookUserName: ''
    });
  });

  it('formats status and expiry text in Beijing time', () => {
    expect(formatFacebookAuthStatusText('connected', '2026-08-11T06:48:49.349Z')).toBe(
      '授权状态：已连接｜过期时间：2026-08-11 14:48:49'
    );
    expect(formatFacebookAuthStatusText('permission-missing', '')).toBe('授权状态：权限不足');
    expect(formatFacebookAuthStatusText('expired', '')).toBe('授权状态：Token 已过期');
    expect(formatFacebookAuthStatusText('disconnected', '2026-08-11T06:48:49.349Z')).toBe(
      '授权状态：未连接'
    );
  });
});
