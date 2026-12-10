import type { AutomationConfig, MetaApiDebugEntry } from '../../shared/types.js';

const SENSITIVE_KEY = /^(?:access[_-]?token|token|app[_-]?secret|appsecret_proof|client[_-]?secret|secret|password|authorization|cookie|set-cookie|proxy[_-]?(?:username|password))$/i;
const SENSITIVE_TEXT = /(["']?\b(?:access[_-]?token|token|app[_-]?secret|appsecret_proof|client[_-]?secret|secret|password|authorization|cookie|proxy[_-]?(?:username|password))\b["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;}\]]+)/gi;
const BEARER_TOKEN = /\bBearer\s+[^\s"',;]+/gi;

export interface MetaApiDebugEntryInput extends Omit<MetaApiDebugEntry, 'url' | 'path' | 'requestHeaders' | 'requestPayload' | 'responseHeaders' | 'responseBody' | 'networkError'> {
  url: string;
  requestHeaders: Record<string, string>;
  requestPayload: Record<string, unknown>;
  responseHeaders?: Record<string, string>;
  responseBody?: unknown;
  networkError?: string;
}

export function sanitizeMetaApiDebugEntry(
  input: MetaApiDebugEntryInput,
  config: AutomationConfig,
  additionalSecrets: string[] = []
): MetaApiDebugEntry {
  const secrets = [config.accessToken, config.proxy.username, config.proxy.password, ...additionalSecrets]
    .map((value) => value.trim())
    .filter(Boolean);
  const safeUrl = sanitizeUrl(input.url, secrets);
  const safePath = sanitizeText(new URL(input.url).pathname, secrets);
  return {
    ...input,
    path: safePath,
    url: safeUrl,
    requestHeaders: sanitizeValue(input.requestHeaders, secrets, new WeakSet()) as Record<string, string>,
    requestPayload: sanitizeValue(input.requestPayload, secrets, new WeakSet()) as Record<string, unknown>,
    responseHeaders: sanitizeValue(input.responseHeaders ?? {}, secrets, new WeakSet()) as Record<string, string>,
    responseBody: sanitizeValue(input.responseBody ?? null, secrets, new WeakSet()),
    statusText: sanitizeText(input.statusText, secrets),
    networkError: sanitizeText(input.networkError ?? '', secrets)
  };
}

function sanitizeUrl(rawUrl: string, secrets: string[]): string {
  const url = new URL(rawUrl);
  for (const key of [...url.searchParams.keys()]) {
    if (SENSITIVE_KEY.test(key)) {
      url.searchParams.delete(key);
    }
  }
  return sanitizeText(url.toString(), secrets);
}

function sanitizeValue(value: unknown, secrets: string[], seen: WeakSet<object>): unknown {
  if (typeof value === 'string') return sanitizeText(value, secrets);
  if (Array.isArray(value)) return value.map((item) => sanitizeValue(item, secrets, seen));
  if (!value || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  const output: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    output[key] = SENSITIVE_KEY.test(key) ? '[REDACTED]' : sanitizeValue(item, secrets, seen);
  }
  seen.delete(value);
  return output;
}

function sanitizeText(value: string, secrets: string[]): string {
  let output = value.replace(BEARER_TOKEN, 'Bearer [REDACTED]').replace(SENSITIVE_TEXT, '$1[REDACTED]');
  for (const secret of secrets) output = output.replaceAll(secret, '[REDACTED]');
  return output;
}
