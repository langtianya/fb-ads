import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import { sanitizeMetaApiDebugEntry } from './metaApiDebug.js';

describe('sanitizeMetaApiDebugEntry', () => {
  it('removes credentials while preserving Graph diagnostics', () => {
    const config = {
      ...defaultAutomationConfig(),
      accessToken: 'TOP_SECRET_TOKEN',
      proxy: { ...defaultAutomationConfig().proxy, username: 'proxy-user', password: 'proxy-pass' }
    };
    const entry = sanitizeMetaApiDebugEntry({
      id: 'one', sequence: 1, attempt: 1,
      startedAt: '2026-07-18T00:00:00.000Z', finishedAt: '2026-07-18T00:00:01.000Z', durationMs: 1000,
      method: 'GET',
      url: 'https://graph.facebook.com/v25.0/me?access_token=TOP_SECRET_TOKEN&fields=id',
      requestHeaders: { Authorization: 'Bearer TOP_SECRET_TOKEN' },
      requestPayload: { access_token: 'TOP_SECRET_TOKEN', nested: `value TOP_SECRET_TOKEN` },
      status: 400, statusText: 'Bad Request',
      responseHeaders: { 'x-fb-trace-id': 'TRACE' },
      responseBody: { error: { message: 'token=TOP_SECRET_TOKEN client_secret=CLIENT_SECRET', code: 190, fbtrace_id: 'TRACE' } },
      networkError: 'proxy proxy-pass'
    }, config);
    const serialized = JSON.stringify(entry);
    expect(entry.url).toBe('https://graph.facebook.com/v25.0/me?fields=id');
    expect(serialized).not.toContain('TOP_SECRET_TOKEN');
    expect(serialized).not.toContain('proxy-pass');
    expect(serialized).not.toContain('CLIENT_SECRET');
    expect(serialized).toContain('TRACE');
    expect(serialized).toContain('190');
  });

  it('keeps path extraction stable when a configured secret overlaps the host name', () => {
    const config = {
      ...defaultAutomationConfig(),
      proxy: { ...defaultAutomationConfig().proxy, username: 'graph', password: '' }
    };
    const entry = sanitizeMetaApiDebugEntry({
      id: 'two', sequence: 2, attempt: 1,
      startedAt: '', finishedAt: '', durationMs: 0, method: 'GET',
      url: 'https://graph.facebook.com/v25.0/me', requestHeaders: {}, requestPayload: {},
      status: 200, statusText: 'OK'
    }, config);
    expect(entry.path).toBe('/v25.0/me');
    expect(entry.url).not.toContain('graph');
  });

  it('redacts a request-scoped Page token that is different from the configured User token', () => {
    const entry = sanitizeMetaApiDebugEntry({
      id: 'page-token', sequence: 3, attempt: 1,
      startedAt: '', finishedAt: '', durationMs: 0, method: 'GET',
      url: 'https://graph.facebook.com/v25.0/page_post?access_token=PAGE_SECRET',
      requestHeaders: {}, requestPayload: { access_token: 'PAGE_SECRET' },
      status: 400, statusText: 'Bad Request',
      responseBody: { error: { message: 'Rejected PAGE_SECRET' } },
      networkError: 'Network PAGE_SECRET'
    }, { ...defaultAutomationConfig(), accessToken: 'USER_SECRET' }, ['PAGE_SECRET']);
    expect(JSON.stringify(entry)).not.toContain('PAGE_SECRET');
    expect(entry.url).not.toContain('access_token');
  });
});
