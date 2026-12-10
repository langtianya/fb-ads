import type { AutomationConfig, CustomMetaApiRequest } from '../shared/types.js';

const INVALID_CUSTOM_META_API_REQUEST = '自定义 Meta API 请求参数无效';
const UNSUPPORTED_CUSTOM_META_API_METHOD = '自定义 Meta API 请求只支持 GET 或 POST';

export interface CustomMetaApiRequestPayload {
  config: AutomationConfig;
  request: CustomMetaApiRequest;
}

export function parseCustomMetaApiRequestPayload(payload: unknown): CustomMetaApiRequestPayload {
  if (!isNonEmptyRecord(payload) || !isNonEmptyRecord(payload.config)) {
    throw new Error(INVALID_CUSTOM_META_API_REQUEST);
  }

  return {
    config: payload.config as unknown as AutomationConfig,
    request: parseCustomMetaApiRequest(payload.request)
  };
}

export function parseCustomMetaApiRequest(request: unknown): CustomMetaApiRequest {
  if (!isNonEmptyRecord(request) || typeof request.url !== 'string') {
    throw new Error(INVALID_CUSTOM_META_API_REQUEST);
  }
  if (request.method !== 'GET' && request.method !== 'POST') {
    throw new Error(UNSUPPORTED_CUSTOM_META_API_METHOD);
  }
  return { method: request.method, url: request.url };
}

export function assertMetaApiMethod(method: unknown): asserts method is CustomMetaApiRequest['method'] {
  if (method !== 'GET' && method !== 'POST') {
    throw new Error(UNSUPPORTED_CUSTOM_META_API_METHOD);
  }
}

function isNonEmptyRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object'
    && value !== null
    && !Array.isArray(value)
    && Object.keys(value).length > 0;
}
