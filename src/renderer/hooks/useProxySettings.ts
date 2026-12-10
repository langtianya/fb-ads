import { useState, type Dispatch, type SetStateAction } from 'react';
import { parseProxyShortcut } from '../../shared/proxyShortcut.js';
import type {
  AutomationConfig,
  ExecutionLogEntry,
  ProxyConfig,
  ProxyLatencyReport,
  ProxyType
} from '../../shared/types.js';

export type ProxySelectValue = 'none' | ProxyType;

interface UseProxySettingsOptions {
  config: AutomationConfig;
  setConfig: Dispatch<SetStateAction<AutomationConfig>>;
  setStatus(message: string): void;
  appendExecutionLog(level: ExecutionLogEntry['level'], message: string): void;
  resetExecutionState(): void;
  isCockpitLocked(): boolean;
}

export function useProxySettings({
  config,
  setConfig,
  setStatus,
  appendExecutionLog,
  resetExecutionState,
  isCockpitLocked
}: UseProxySettingsOptions) {
  const [proxyLatency, setProxyLatency] = useState<ProxyLatencyReport | null>(null);
  const [proxyTesting, setProxyTesting] = useState(false);
  const proxyTypeValue: ProxySelectValue = config.proxy.enabled ? config.proxy.type : 'none';

  function patchProxy(patch: Partial<AutomationConfig['proxy']>) {
    if (isCockpitLocked()) {
      return;
    }

    setConfig((current) => ({
      ...current,
      proxy: { ...current.proxy, ...patch }
    }));
    setProxyLatency(null);
    resetExecutionState();
  }

  async function testProxy() {
    if (isCockpitLocked()) {
      return;
    }

    setProxyTesting(true);
    setStatus('正在检测代理延迟');
    appendExecutionLog('info', `开始检测代理：${formatProxyLogTarget(config.proxy)}`);
    try {
      const report = await window.fbAdsAutomation.testProxy(config.proxy);
      setProxyLatency(report);
      appendExecutionLog(report.ok ? 'success' : 'error', formatProxyQueryLogMessage(config.proxy, report));
      setStatus(report.ok ? `代理检测完成：平均 ${report.averageMs}ms` : `代理检测失败：${report.errorMessage}`);
    } catch (error) {
      const message = readErrorMessage(error);
      appendExecutionLog('error', `代理检测失败：${message}`);
      setStatus(`代理检测失败：${message}`);
    } finally {
      setProxyTesting(false);
    }
  }

  function parseProxyHostInput(value: string) {
    if (isCockpitLocked()) {
      return;
    }

    const parsed = parseProxyShortcut(value);
    if (!parsed) {
      return;
    }

    patchProxy({
      enabled: true,
      ...parsed
    });
    setStatus('已自动拆分代理配置');
  }

  function selectProxyType(type: string) {
    if (type === 'none') {
      patchProxy({ enabled: false });
      return;
    }

    patchProxy({ enabled: true, type: type as ProxyType });
  }

  return {
    parseProxyHostInput,
    patchProxy,
    proxyLatency,
    proxyTesting,
    proxyTypeValue,
    selectProxyType,
    testProxy
  };
}

export function formatProxyQueryLogMessage(proxy: ProxyConfig, report: ProxyLatencyReport): string {
  const target = formatProxyLogTarget(proxy);
  if (!report.ok) {
    return `代理检测失败：${target}；${report.errorMessage || '未知错误'}`;
  }

  return [
    `代理检测完成：${target}`,
    `平均 ${report.averageMs}ms`,
    `最小 ${report.minMs}ms`,
    `最大 ${report.maxMs}ms`,
    `共 ${report.attempts} 次`
  ].join('；');
}

function formatProxyLogTarget(proxy: ProxyConfig): string {
  if (!proxy.enabled || !proxy.host.trim() || !proxy.port) {
    return '未启用代理';
  }

  return `${proxy.type.toUpperCase()} ${proxy.host.trim()}:${proxy.port}`;
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : '未知错误';
}
