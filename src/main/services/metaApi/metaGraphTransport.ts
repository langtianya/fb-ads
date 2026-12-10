import type { AutomationConfig, MetaApiDebugEntry, ProxyConfig } from '../../../shared/types.js';
import { ProxyAgent } from 'undici';
import { sanitizeMetaApiDebugEntry } from '../metaApiDebug.js';
import {
  createMetaRateLimiter,
  readMetaUsageSnapshot,
  type MetaRateLimiter
} from '../metaRateLimiter.js';
import { buildProxyUri, normalizeProxyConfig } from '../proxyConfig.js';
import type {
  FetchWithProxy,
  MetaGraphTransportOptions,
  MetaRateLimitResponseDiagnostics,
  MetaRateLimitRetryEvent,
  MetaRateLimitRetryWaitDecision,
  MetaRequest,
  MetaResponseBody,
  MetaUsageEvent
} from './metaApiContracts.js';
import { formatMetaErrorMessage, mapMetaNetworkErrorMessage, MetaApiError } from './metaApiErrors.js';
import { assertMetaApiMethod } from '../../customMetaApiRequestValidation.js';

let metaApiDebugSequence = 0;

export class MetaGraphTransport {
  private readonly fetchImpl: FetchWithProxy;
  private readonly createProxyDispatcher: (proxy: ProxyConfig) => unknown;
  private readonly rateLimiter: MetaRateLimiter;
  private readonly onUsage: ((event: MetaUsageEvent) => void | Promise<void>) | undefined;
  private readonly onRateLimitRetry: ((event: MetaRateLimitRetryEvent) => void | Promise<void>) | undefined;
  private readonly onDebugEntry: ((entry: MetaApiDebugEntry) => void | Promise<void>) | undefined;
  private readonly waitForRateLimitRetry: (waitMs: number) => Promise<void>;
  private readonly rateLimitRetryWaitMs: number;
  private readonly rateLimitRetryMaxAttempts: number;
  private readonly waitForNetworkRetry: (waitMs: number) => Promise<void>;
  private readonly networkRetryWaitMs: number;
  private readonly networkMaxAttempts: number;

  constructor(options: MetaGraphTransportOptions = {}) {
    this.fetchImpl = options.fetch ?? fetch;
    this.createProxyDispatcher = options.createProxyDispatcher ?? createDefaultProxyDispatcher;
    this.rateLimiter = options.rateLimiter ?? createMetaRateLimiter(options.onRateLimitWait ? { onWait: options.onRateLimitWait } : {});
    this.onUsage = options.onUsage;
    this.onRateLimitRetry = options.onRateLimitRetry;
    this.onDebugEntry = options.onDebugEntry;
    this.waitForRateLimitRetry = options.waitForRateLimitRetry ?? defaultWait;
    this.rateLimitRetryWaitMs = options.rateLimitRetryWaitMs ?? 600_000;
    this.rateLimitRetryMaxAttempts = options.rateLimitRetryMaxAttempts ?? 3;
    this.waitForNetworkRetry = options.waitForNetworkRetry ?? defaultWait;
    this.networkRetryWaitMs = options.networkRetryWaitMs ?? 5_000;
    this.networkMaxAttempts = options.networkMaxAttempts ?? 3;
  }

  async send<T extends MetaResponseBody = MetaResponseBody>(request: MetaRequest, config: AutomationConfig): Promise<T> {
    assertMetaApiMethod(request.method);
    const init: RequestInit & { dispatcher?: unknown } = { method: request.method };
    if (request.method === 'POST') {
      init.body = request.body ?? JSON.stringify(request.payload);
      if (!request.body) init.headers = { 'Content-Type': 'application/json' };
    }
    const proxy = normalizeProxyConfig(config.proxy);
    if (proxy) init.dispatcher = this.createProxyDispatcher(proxy);

    let retryAttempt = 0;
    let networkAttempt = 1;
    while (true) {
      await this.rateLimiter.waitForSlot(request.method);
      const requestUrl = resolveRequestUrl(request, config);
      const startedAt = new Date();
      const sequence = ++metaApiDebugSequence;
      let response: Response;
      try {
        response = await this.fetchImpl(requestUrl, init);
      } catch (error) {
        const finishedAt = new Date();
        const networkError = error instanceof Error ? mapMetaNetworkErrorMessage(error) : '无法连接 Meta API，请检查网络或代理设置后重试';
        await this.notifyDebugEntry(sanitizeMetaApiDebugEntry({
          id: `meta-api-${sequence}`, sequence, attempt: networkAttempt + retryAttempt,
          tokenContext: readTokenContext(request, config),
          startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(),
          durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()), method: request.method,
          url: requestUrl, requestHeaders: headersToRecord(init.headers), requestPayload: request.payload,
          status: null, statusText: '', networkError
        }, config, readRequestSecrets(request)));
        if (request.method === 'GET' && networkAttempt < this.networkMaxAttempts) {
          networkAttempt += 1;
          await this.waitForNetworkRetry(this.networkRetryWaitMs);
          continue;
        }
        if (error instanceof Error && networkError === error.message) throw error;
        throw new Error(networkError, { cause: error });
      }

      this.rateLimiter.observeResponse(response.headers, config.accountId);
      await this.notifyUsage(request, response, config);
      const responseText = await response.text().catch(() => '');
      const parsedResponse = parseResponseBody<T>(responseText);
      const body = parsedResponse.body;
      const finishedAt = new Date();
      await this.notifyDebugEntry(sanitizeMetaApiDebugEntry({
        id: `meta-api-${sequence}`, sequence, attempt: networkAttempt + retryAttempt,
        tokenContext: readTokenContext(request, config),
        startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(),
        durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()), method: request.method,
        url: requestUrl, requestHeaders: headersToRecord(init.headers), requestPayload: request.payload,
        status: response.status, statusText: response.statusText,
        responseHeaders: headersToRecord(response.headers), responseBody: parsedResponse.displayBody
      }, config, readRequestSecrets(request)));

      if (!response.ok || body.error) {
        if (isRetryableRateLimitResponse(response, body) && retryAttempt < this.rateLimitRetryMaxAttempts) {
          retryAttempt += 1;
          const waitDecision = this.resolveRateLimitRetryWait(response.headers, config);
          await this.notifyRateLimitRetry(request, response, body, waitDecision, retryAttempt, config);
          await this.waitForRateLimitRetry(waitDecision.selectedWaitMs);
          continue;
        }
        throw new MetaApiError(formatMetaErrorMessage(body.error, response.status), body.error?.code ?? 0, response.status, body.error?.error_subcode ?? 0);
      }
      return body;
    }
  }

  private async notifyDebugEntry(entry: MetaApiDebugEntry): Promise<void> {
    try { await this.onDebugEntry?.(entry); } catch { /* Debug logging must not affect API requests. */ }
  }

  private async notifyUsage(request: MetaRequest, response: Response, config: AutomationConfig): Promise<void> {
    const snapshot = readMetaUsageSnapshot(response.headers, config.accountId);
    if (!snapshot) return;
    try { await this.onUsage?.({ method: request.method, path: new URL(resolveGraphUrl(request.url, config.apiVersion)).pathname, status: response.status, snapshot }); } catch { /* Ignore observer errors. */ }
  }

  private resolveRateLimitRetryWait(headers: Headers, config: AutomationConfig): MetaRateLimitRetryWaitDecision {
    const defaultWaitMs = this.rateLimitRetryWaitMs;
    const retryAfterMs = readRetryAfterMs(headers);
    const snapshot = readMetaUsageSnapshot(headers, config.accountId);
    const businessRegainAccessMs = Math.max(0, ...(snapshot?.businessUseCases ?? []).map((usage) => (usage.estimatedTimeToRegainAccessMinutes ?? 0) * 60_000));
    return { defaultWaitMs, retryAfterMs, businessRegainAccessMs, selectedWaitMs: defaultWaitMs };
  }

  private async notifyRateLimitRetry(request: MetaRequest, response: Response, body: MetaResponseBody, waitDecision: MetaRateLimitRetryWaitDecision, retryAttempt: number, config: AutomationConfig): Promise<void> {
    const error = body.error;
    const message = error?.error_user_msg ?? error?.message ?? 'Meta 返回限流，请稍后重试';
    try {
      await this.onRateLimitRetry?.({
        method: request.method, path: new URL(resolveGraphUrl(request.url, config.apiVersion)).pathname, status: response.status,
        code: error?.code ?? 0, subcode: error?.error_subcode ?? 0, message,
        waitMs: waitDecision.selectedWaitMs, waitUntil: new Date(Date.now() + waitDecision.selectedWaitMs).toISOString(),
        attempt: retryAttempt, maxAttempts: this.rateLimitRetryMaxAttempts,
        diagnostics: buildMetaRateLimitResponseDiagnostics(request, response, body, waitDecision, config, message)
      });
    } catch { /* Retry logging must not affect the retry. */ }
  }
}

function createDefaultProxyDispatcher(proxy: ProxyConfig): unknown {
  if (proxy.type === 'socks5') throw new Error('当前 Meta API 请求暂不支持 SOCKS5 代理，请改用 HTTP 或 HTTPS 代理');
  return new ProxyAgent(buildProxyUri(proxy));
}
function defaultWait(ms: number): Promise<void> { return new Promise((resolve) => setTimeout(resolve, ms)); }
function parseResponseBody<T extends MetaResponseBody>(text: string): { body: T; displayBody: unknown } {
  if (!text) return { body: {} as T, displayBody: null };
  try { const parsed = JSON.parse(text) as T; return { body: parsed, displayBody: parsed }; }
  catch { return { body: {} as T, displayBody: text }; }
}
function headersToRecord(headers: HeadersInit | undefined): Record<string, string> { return headers ? Object.fromEntries(new Headers(headers).entries()) : {}; }
function readRequestSecrets(request: MetaRequest): string[] {
  const accessToken = request.payload.access_token;
  return typeof accessToken === 'string' && accessToken.trim() ? [accessToken] : [];
}
function readTokenContext(request: MetaRequest, config: AutomationConfig): MetaApiDebugEntry['tokenContext'] {
  const accessToken = request.payload.access_token;
  if (typeof accessToken !== 'string' || !accessToken.trim()) return 'none';
  return accessToken === config.accessToken ? 'user' : 'page';
}
function resolveRequestUrl(request: MetaRequest, config?: AutomationConfig): string {
  const url = new URL(resolveGraphUrl(request.url, config?.apiVersion ?? 'v25.0'));
  if (request.method !== 'GET') return url.toString();
  for (const [key, value] of Object.entries(request.payload)) if (value !== undefined) url.searchParams.set(key, String(value));
  return url.toString();
}
function resolveGraphUrl(path: string, apiVersion: string): string {
  if (/^https:\/\/graph\.facebook\.com(?:\/|$)/.test(path)) return path;
  const version = /^v\d+\.\d+$/.test(apiVersion.trim()) ? apiVersion.trim() : 'v25.0';
  return `https://graph.facebook.com/${version}/${path.trim().replace(/^\/+/, '')}`;
}
function isRetryableRateLimitResponse(response: Response, body: MetaResponseBody): boolean { return response.status === 429 || [4, 17, 32, 613].includes(body.error?.code ?? 0); }
function readRetryAfterMs(headers: Headers): number {
  const seconds = Number(headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
}
const META_RATE_LIMIT_DIAGNOSTIC_HEADERS = ['retry-after', 'x-app-usage', 'x-ad-account-usage', 'x-business-use-case-usage'];
function buildMetaRateLimitResponseDiagnostics(request: MetaRequest, response: Response, body: MetaResponseBody, waitDecision: MetaRateLimitRetryWaitDecision, config: AutomationConfig, message: string): MetaRateLimitResponseDiagnostics {
  const error = body.error;
  const headers: Record<string, string> = {};
  for (const header of META_RATE_LIMIT_DIAGNOSTIC_HEADERS) { const value = response.headers.get(header); if (value) headers[header] = value; }
  return { method: request.method, path: new URL(resolveGraphUrl(request.url, config.apiVersion)).pathname, status: response.status, code: error?.code ?? 0, subcode: error?.error_subcode ?? 0, message, ...(error?.fbtrace_id ? { trace: error.fbtrace_id } : {}), headers, usageSnapshot: readMetaUsageSnapshot(response.headers, config.accountId), waitDecision };
}
