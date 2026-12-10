import { ProxyAgent } from 'undici';
import type { ProxyConfig, ProxyLatencyGrade, ProxyLatencyReport } from '../../shared/types.js';
import { buildProxyUri, normalizeProxyConfig } from './proxyConfig.js';

type FetchWithProxy = (input: string, init?: RequestInit & { dispatcher?: unknown }) => Promise<Response>;

export interface ProxyLatencyOptions {
  attempts?: number;
  targetUrl?: string;
  timeoutMs?: number;
  fetch?: FetchWithProxy;
  now?: () => number;
  createProxyDispatcher?(proxy: ProxyConfig): unknown;
}

export async function testProxyLatency(
  proxy: ProxyConfig,
  options: ProxyLatencyOptions = {}
): Promise<ProxyLatencyReport> {
  const normalized = normalizeProxyConfig(proxy);
  if (!normalized?.host || !Number.isInteger(normalized.port) || normalized.port < 1) {
    return buildFailedReport('请先启用代理并填写代理主机和端口');
  }

  const attempts = options.attempts ?? 3;
  const fetchImpl = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const targetUrl = options.targetUrl ?? 'https://graph.facebook.com/';

  try {
    const dispatcher = (options.createProxyDispatcher ?? createProxyDispatcher)(normalized);
    const samples: number[] = [];

    for (let index = 0; index < attempts; index += 1) {
      const startedAt = now();
      await fetchWithTimeout(fetchImpl, targetUrl, dispatcher, options.timeoutMs ?? 8000);
      samples.push(Math.max(0, Math.round(now() - startedAt)));
    }

    const averageMs = Math.round(samples.reduce((sum, value) => sum + value, 0) / samples.length);
    const maxMs = Math.max(...samples);
    const minMs = Math.min(...samples);

    return {
      ok: true,
      grade: gradeLatency(averageMs),
      averageMs,
      maxMs,
      minMs,
      attempts: samples.length,
      errorMessage: ''
    };
  } catch (error) {
    return buildFailedReport(readErrorMessage(error));
  }
}

function gradeLatency(averageMs: number): ProxyLatencyGrade {
  if (averageMs < 800) {
    return 'good';
  }
  if (averageMs < 2000) {
    return 'normal';
  }
  return 'poor';
}

async function fetchWithTimeout(
  fetchImpl: FetchWithProxy,
  targetUrl: string,
  dispatcher: unknown,
  timeoutMs: number
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetchImpl(targetUrl, {
      method: 'GET',
      cache: 'no-store',
      dispatcher,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

function createProxyDispatcher(proxy: ProxyConfig): unknown {
  if (proxy.type === 'socks5') {
    throw new Error('当前检测暂不支持 SOCKS5 代理，请改用 HTTP 或 HTTPS 代理');
  }

  return new ProxyAgent(buildProxyUri(proxy));
}

function buildFailedReport(errorMessage: string): ProxyLatencyReport {
  return {
    ok: false,
    grade: 'poor',
    averageMs: 0,
    maxMs: 0,
    minMs: 0,
    attempts: 0,
    errorMessage
  };
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : '代理检测失败';
}
