import type { AutomationConfig } from '../../../shared/types.js';
import { isMetaNetworkErrorMessage, MetaApiError } from './metaApiErrors.js';
import { MetaGraphPaginationError, type MetaGraphGatewayLike } from './metaGraphGateway.js';
import type { MetaRequest } from './metaApiContracts.js';

export async function listMetaPages<T>(
  gateway: MetaGraphGatewayLike,
  initialRequest: MetaRequest,
  label: string,
  config: AutomationConfig
): Promise<T[]> {
  const fields = typeof initialRequest.payload.fields === 'string' ? initialRequest.payload.fields : '';
  const payload = { ...initialRequest.payload };
  const limit = Number(payload.limit);
  delete payload.fields;
  delete payload.limit;
  try {
    return await gateway.listAll<T>(initialRequest.url, fields, config, {
      label,
      payload,
      ...(Number.isFinite(limit) && limit > 0 ? { limit } : {})
    });
  } catch (error) {
    if (!(error instanceof MetaGraphPaginationError)) throw error;
    if (error.page === 1 && error.originalError instanceof Error && isMetaNetworkErrorMessage(error.originalError.message)) {
      throw error.originalError;
    }
    throw contextualizePagedQueryError(error.originalError, label, error.page);
  }
}

function contextualizePagedQueryError(error: unknown, label: string, page: number): Error {
  const message = error instanceof Error && error.message ? error.message : String(error);
  if (isMetaNetworkErrorMessage(message)) return error instanceof Error ? error : new Error(message);
  const prefix = page > 1 ? `${label}分页查询失败（第 ${page} 页）` : `${label}查询失败`;
  if (error instanceof MetaApiError) {
    return new MetaApiError(`${prefix}：${error.message}`, error.code, error.status, error.subcode);
  }
  return new Error(`${prefix}：${message}`);
}
