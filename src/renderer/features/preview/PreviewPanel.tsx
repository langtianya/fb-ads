import { formatSourceTypeLabel } from '../../../shared/displayLabels.js';
import type { AdAccountOption, PlannedTask, TaskPreview } from '../../../shared/types.js';
import { WorkspacePanelFrame } from '../../components/WorkspacePanelFrame.js';
import { useTranslation } from 'react-i18next';

export function PreviewPanel({
  accounts,
  selectedIds,
  preview
}: {
  accounts: AdAccountOption[];
  selectedIds: string[];
  preview: TaskPreview | null;
}) {
  const { t, i18n } = useTranslation();
  if (!preview) {
    return (
      <WorkspacePanelFrame
        accounts={accounts}
        selectedIds={selectedIds}
        showAccountOverview={false}
        bodyClassName="empty-state"
      >
        <span>{t('preview.empty')}</span>
      </WorkspacePanelFrame>
    );
  }

  const blockingErrors = preview.validationErrors.filter((error) => error.severity !== 'warning');
  const warnings = preview.validationErrors.filter((error) => error.severity === 'warning');
  if (blockingErrors.length > 0) {
    return (
      <WorkspacePanelFrame
        accounts={accounts}
        selectedIds={selectedIds}
        showAccountOverview={false}
        bodyClassName="scroll-panel"
      >
        <h2>{t('preview.configError')}</h2>
        <ul className="error-list">
          {blockingErrors.map((error) => (
            <li key={`${error.field}-${error.message}`}>{i18n.resolvedLanguage === 'en-US' ? t('preview.genericError') : error.message}</li>
          ))}
        </ul>
      </WorkspacePanelFrame>
    );
  }

  return (
    <WorkspacePanelFrame
      accounts={accounts}
      selectedIds={selectedIds}
      showAccountOverview={false}
      bodyClassName="table-panel"
    >
      {warnings.length > 0 ? <ul className="warning-list" role="status">
        {warnings.map((warning) => <li key={`${warning.field}-${warning.message}`}>{warning.message}</li>)}
      </ul> : null}
      <TaskTable tasks={preview.tasks} />
    </WorkspacePanelFrame>
  );
}

export function TaskTable({ tasks }: { tasks: PlannedTask[] }) {
  const { t } = useTranslation();
  return (
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>{t('preview.account')}</th>
          <th>{t('preview.source')}</th>
          <th>{t('preview.type')}</th>
          <th>{t('preview.budget')}</th>
          <th>{t('preview.startTime')}</th>
          <th>{t('preview.rule')}</th>
          <th>{t('preview.status')}</th>
        </tr>
      </thead>
      <tbody>
        {tasks.map((task) => (
          <tr key={task.id}>
            <td>{task.index}</td>
            <td>{task.accountId}</td>
            <td>{formatTaskObjectLabel(task, t)}</td>
            <td>{task.operationMode === 'create-ad' ? t('preview.createAd') : formatSourceTypeLabel(task.sourceType)}</td>
            <td>{task.budget}</td>
            <td>{task.scheduledStartTime}</td>
            <td>{task.ruleTemplateId || '-'}</td>
            <td>{task.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function formatSourceLabel(sourceName: string, sourceId: string): string {
  return sourceName ? `${sourceName} / ${sourceId}` : sourceId;
}

function formatTaskObjectLabel(task: PlannedTask, t: (key: string) => string): string {
  if (task.operationMode === 'create-ad') {
    return task.createAdObjective === 'engagement' ? t('preview.engagementAd') : t('preview.salesAd');
  }
  return formatSourceLabel(task.sourceName, task.sourceId);
}
