import type { MetaApiDebugEntry, ProxyConfig } from '../../../shared/types.js';
import type {
  MetaRateLimiter,
  MetaRateLimitWaitEvent,
  MetaUsageSnapshot
} from '../metaRateLimiter.js';

export interface MetaRequest {
  method: 'POST' | 'GET';
  url: string;
  payload: Record<string, unknown>;
  body?: BodyInit;
}

export interface MetaResponseBody {
  id?: string;
  copied_campaign_id?: string;
  copied_adset_id?: string;
  copied_ad_id?: string;
  ad_object_ids?: Array<{ ad_object_type?: string; source_id?: string; copied_id?: string }>;
  success?: boolean;
  error?: {
    message?: string;
    error_user_title?: string;
    error_user_msg?: string;
    code?: number;
    error_subcode?: number;
    fbtrace_id?: string;
    error_data?: { blame_field_specs?: unknown };
  };
}

export type FetchWithProxy = (
  input: string,
  init?: RequestInit & { dispatcher?: unknown }
) => Promise<Response>;

export interface MetaUsageEvent {
  method: MetaRequest['method'];
  path: string;
  status: number;
  snapshot: MetaUsageSnapshot;
}

export interface MetaRateLimitRetryWaitDecision {
  defaultWaitMs: number;
  retryAfterMs: number;
  businessRegainAccessMs: number;
  selectedWaitMs: number;
}

export interface MetaRateLimitResponseDiagnostics {
  method: MetaRequest['method'];
  path: string;
  status: number;
  code: number;
  subcode: number;
  message: string;
  trace?: string;
  headers: Record<string, string>;
  usageSnapshot: MetaUsageSnapshot | null;
  waitDecision: MetaRateLimitRetryWaitDecision;
}

export interface MetaRateLimitRetryEvent {
  method: MetaRequest['method'];
  path: string;
  status: number;
  code: number;
  subcode: number;
  message: string;
  waitMs: number;
  waitUntil: string;
  attempt: number;
  maxAttempts: number;
  diagnostics: MetaRateLimitResponseDiagnostics;
}

export interface MetaGraphTransportOptions {
  fetch?: FetchWithProxy;
  createProxyDispatcher?(proxy: ProxyConfig): unknown;
  rateLimiter?: MetaRateLimiter;
  onRateLimitWait?: (event: MetaRateLimitWaitEvent) => void | Promise<void>;
  onUsage?: (event: MetaUsageEvent) => void | Promise<void>;
  onRateLimitRetry?: (event: MetaRateLimitRetryEvent) => void | Promise<void>;
  onDebugEntry?: (entry: MetaApiDebugEntry) => void | Promise<void>;
  waitForRateLimitRetry?: (waitMs: number) => Promise<void>;
  waitForNetworkRetry?: (waitMs: number) => Promise<void>;
  rateLimitRetryWaitMs?: number;
  rateLimitRetryMaxAttempts?: number;
  networkRetryWaitMs?: number;
  networkMaxAttempts?: number;
}
