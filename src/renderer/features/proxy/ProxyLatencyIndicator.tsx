import type { ProxyLatencyReport } from '../../../shared/types.js';
import { useTranslation } from 'react-i18next';

type ProxyLatencyUiState = 'idle' | 'testing' | ProxyLatencyReport['grade'];

export function ProxyLatencyIndicator({
  report,
  testing
}: {
  report: ProxyLatencyReport | null;
  testing: boolean;
}) {
  const { t } = useTranslation();
  const state: ProxyLatencyUiState = testing ? 'testing' : report?.grade ?? 'idle';
  const latencyText = testing ? t('proxyLatency.testing') : !report ? t('proxyLatency.idle')
    : !report.ok ? report.errorMessage || t('proxyLatency.failed')
    : t('proxyLatency.report', { average: report.averageMs, max: report.maxMs, min: report.minMs });
  return (
    <>
      <span className={`proxy-latency-dot ${state}`} title={latencyText} />
      <span className="proxy-latency-text proxy-latency-text-row" title={latencyText}>
        {latencyText}
      </span>
    </>
  );
}

export function formatProxyLatencyText(report: ProxyLatencyReport | null, testing: boolean): string {
  if (testing) {
    return '检测中...';
  }

  if (!report) {
    return '未检测';
  }

  if (!report.ok) {
    return report.errorMessage || '检测失败';
  }

  return `平均延迟：${report.averageMs}ms，最大延迟：${report.maxMs}ms，最小延迟：${report.minMs}ms`;
}
