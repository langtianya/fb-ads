import type { ExecutionReport, TaskPreview } from '../../shared/types.js';
import { useTranslation } from 'react-i18next';

export function MetricStrip({ preview, report }: { preview: TaskPreview | null; report: ExecutionReport }) {
  const { t } = useTranslation();
  const total = preview?.summary.total ?? report.summary.total;
  const batchCount = preview?.summary.batchCount ?? 0;

  return (
    <div className="metrics">
      <Metric label={t('metrics.previewTasks')} value={total} />
      <Metric label={t('metrics.batches')} value={batchCount} />
      <Metric label={t('metrics.success')} value={report.summary.success} tone="success" />
      <Metric label={t('metrics.failed')} value={report.summary.failed} tone="danger" />
      <Metric label={t('metrics.skipped')} value={report.summary.skipped} tone="warning" />
      <Metric label={t('metrics.partial')} value={report.summary.partialSuccess} tone="warning" />
      <Metric label={t('metrics.manual')} value={report.summary.manualReview} tone="warning" />
    </div>
  );
}

export function Metric({ label, value, tone = 'neutral' }: { label: string; value: number; tone?: string }) {
  return (
    <div className={`metric ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
