import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../shared/defaultConfig.js';
import {
  parseCustomMetaApiRequest,
  parseCustomMetaApiRequestPayload
} from './customMetaApiRequestValidation.js';

describe('custom Meta API request runtime validation', () => {
  const config = defaultAutomationConfig();

  it.each(['GET', 'POST'] as const)('accepts a valid %s IPC payload', (method) => {
    expect(parseCustomMetaApiRequestPayload({ config, request: { method, url: '/me' } })).toEqual({
      config,
      request: { method, url: '/me' }
    });
  });

  it.each(['DELETE', 'PATCH', 'get', 'post', undefined, 1])('rejects unsupported method %s', (method) => {
    expect(() => parseCustomMetaApiRequest({ method, url: '/me' })).toThrow(
      '自定义 Meta API 请求只支持 GET 或 POST'
    );
  });

  it.each([null, [], 'payload'])('rejects malformed IPC payload %j', (payload) => {
    expect(() => parseCustomMetaApiRequestPayload(payload)).toThrow('自定义 Meta API 请求参数无效');
  });

  it.each([
    {},
    { config, request: null },
    { config: [], request: { method: 'GET', url: '/me' } },
    { config: {}, request: { method: 'GET', url: '/me' } },
    { config, request: [] },
    { config, request: { method: 'GET' } },
    { config, request: { method: 'GET', url: 1 } }
  ])('rejects an invalid payload envelope', (payload) => {
    expect(() => parseCustomMetaApiRequestPayload(payload)).toThrow('自定义 Meta API 请求参数无效');
  });
});
