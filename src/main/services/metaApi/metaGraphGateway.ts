import type { AutomationConfig } from '../../../shared/types.js';
import type {
  MetaGraphTransportOptions,
  MetaRequest,
  MetaResponseBody
} from './metaApiContracts.js';
import { MetaGraphTransport } from './metaGraphTransport.js';

interface MetaListResponse<T> extends MetaResponseBody {
  data?: T[];
  paging?: { next?: string };
}

export class MetaGraphPaginationError extends Error {
  constructor(
    public readonly page: number,
    public readonly originalError: unknown
  ) {
    super(originalError instanceof Error ? originalError.message : '未知错误', {
      cause: originalError
    });
  }
}

export interface MetaGraphGatewayLike {
  request<T extends MetaResponseBody = MetaResponseBody>(
    request: MetaRequest,
    config: AutomationConfig
  ): Promise<T>;
  get<T extends MetaResponseBody = MetaResponseBody>(
    path: string,
    fields: string,
    config: AutomationConfig,
    payload?: Record<string, unknown>
  ): Promise<T>;
  post<T extends MetaResponseBody = MetaResponseBody>(
    path: string,
    payload: Record<string, unknown>,
    config: AutomationConfig
  ): Promise<T>;
  listAll<T>(
    path: string,
    fields: string,
    config: AutomationConfig,
    options?: {
      limit?: number;
      label?: string;
      payload?: Record<string, unknown>;
      stopWhen?: (rows: T[]) => boolean;
    }
  ): Promise<T[]>;
  url(path: string, config: AutomationConfig): string;
}

/**
 * The only Meta Graph networking boundary used by domain services.
 * It owns URL/version normalization, user-token injection and pagination.
 */
export class MetaGraphGateway implements MetaGraphGatewayLike {
  private readonly transport: MetaGraphTransport;

  constructor(options: MetaGraphTransportOptions = {}) {
    this.transport = new MetaGraphTransport(options);
  }

  request<T extends MetaResponseBody = MetaResponseBody>(
    request: MetaRequest,
    config: AutomationConfig
  ): Promise<T> {
    const payload = { ...request.payload };
    if (!readToken(payload) && config.accessToken.trim()) {
      payload.access_token = config.accessToken.trim();
    }
    return this.transport.send<T>({ ...request, url: this.url(request.url, config), payload }, config);
  }

  get<T extends MetaResponseBody = MetaResponseBody>(
    path: string,
    fields: string,
    config: AutomationConfig,
    payload: Record<string, unknown> = {}
  ): Promise<T> {
    return this.request<T>({
      method: 'GET',
      url: path,
      payload: { ...payload, ...(fields ? { fields } : {}) }
    }, config);
  }

  post<T extends MetaResponseBody = MetaResponseBody>(
    path: string,
    payload: Record<string, unknown>,
    config: AutomationConfig
  ): Promise<T> {
    return this.request<T>({
      method: 'POST',
      url: path,
      payload
    }, config);
  }

  async listAll<T>(
    path: string,
    fields: string,
    config: AutomationConfig,
    options: {
      limit?: number;
      label?: string;
      payload?: Record<string, unknown>;
      stopWhen?: (rows: T[]) => boolean;
    } = {}
  ): Promise<T[]> {
    const rows: T[] = [];
    let page = 1;
    const explicitToken = readToken(options.payload ?? {});
    let request: MetaRequest | undefined = {
      method: 'GET',
      url: path,
      payload: { ...options.payload, fields, limit: String(options.limit ?? 200) }
    };
    while (request) {
      try {
        const body: MetaListResponse<T> = await this.request<MetaListResponse<T>>(request, config);
        rows.push(...(body.data ?? []));
        if (options.stopWhen?.(rows)) break;
        request = body.paging?.next
          ? {
              method: 'GET',
              url: body.paging.next,
              payload: explicitToken ? { access_token: explicitToken } : {}
            }
          : undefined;
        page += 1;
      } catch (error) {
        throw new MetaGraphPaginationError(page, error);
      }
    }
    return rows;
  }

  url(path: string, config: AutomationConfig): string {
    return buildMetaGraphUrl(path, config.apiVersion);
  }

}

export function buildMetaGraphUrl(path: string, apiVersion: string): string {
  if (/^https:\/\/graph\.facebook\.com(?:\/|$)/.test(path)) return path;
  const normalizedPath = path.trim().replace(/^\/+/, '');
  return `https://graph.facebook.com/${normalizeApiVersion(apiVersion)}/${normalizedPath}`;
}

export function normalizeApiVersion(value: string): string {
  const version = value.trim();
  return /^v\d+\.\d+$/.test(version) ? version : 'v25.0';
}

function readToken(payload: Record<string, unknown>): string {
  const token = payload.access_token;
  return typeof token === 'string' ? token.trim() : '';
}
