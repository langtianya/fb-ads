import type { AdAccountOption, MetaPreflightReport, PreflightCheck } from '../../../shared/types.js';
import { WorkspacePanelFrame } from '../../components/WorkspacePanelFrame.js';
import { useTranslation } from 'react-i18next';

export function PreflightPanel({
  accounts,
  selectedIds,
  report
}: {
  accounts: AdAccountOption[];
  selectedIds: string[];
  report: MetaPreflightReport | null;
}) {
  const { t } = useTranslation();
  if (!report) {
    return (
      <WorkspacePanelFrame
        accounts={accounts}
        selectedIds={selectedIds}
        showAccountOverview={false}
        bodyClassName="empty-state"
      >
        <span>{t('preview.notChecked')}</span>
      </WorkspacePanelFrame>
    );
  }

  return (
    <WorkspacePanelFrame
      accounts={accounts}
      selectedIds={selectedIds}
      showAccountOverview={false}
      bodyClassName="preflight-panel"
    >
      <div className="preflight-head">
        <div>
          <h2>{report.ok ? t('preview.available') : t('preview.needsAttention')}</h2>
          <span>{new Date(report.checkedAt).toLocaleString()}</span>
        </div>
        <div className="preflight-summary">
          <strong>{report.summary.success}</strong>
          <span>{t('preview.passed')}</span>
          <strong>{report.summary.warning}</strong>
          <span>{t('preview.warning')}</span>
          <strong>{report.summary.failed}</strong>
          <span>{t('preview.failed')}</span>
        </div>
      </div>
      <div className="check-list">
        {report.checks.map((check) => (
          <PreflightCheckItem key={check.id} check={check} />
        ))}
      </div>
    </WorkspacePanelFrame>
  );
}

function PreflightCheckItem({ check }: { check: PreflightCheck }) {
  const { t } = useTranslation();
  const label = {
    success: t('preview.passed'),
    warning: t('preview.warning'),
    failed: t('preview.failed'),
    skipped: t('preview.skipped')
  }[check.status];

  return (
    <div className={`check-item ${check.status}`}>
      <div className="check-main">
        <strong>{check.label}</strong>
        <p>{check.message}</p>
      </div>
      <span className="check-detail">{check.detail || '-'}</span>
      <span className="check-badge">{label}</span>
    </div>
  );
}
