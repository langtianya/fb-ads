import type { AdAccountOption, TaskResult } from '../../../shared/types.js';
import { WorkspacePanelFrame } from '../../components/WorkspacePanelFrame.js';
import { useTranslation } from 'react-i18next';

export function ResultsPanel({
  accounts,
  selectedIds,
  results
}: {
  accounts: AdAccountOption[];
  selectedIds: string[];
  results: TaskResult[];
}) {
  const { t } = useTranslation();
  if (results.length === 0) {
    return (
      <WorkspacePanelFrame
        accounts={accounts}
        selectedIds={selectedIds}
        showAccountOverview={false}
        bodyClassName="empty-state"
      >
        <span>{t('results.empty')}</span>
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
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>{t('results.account')}</th>
            <th>{t('results.source')}</th>
            <th>{t('results.newObjectId')}</th>
            <th>{t('results.status')}</th>
            <th>{t('results.completed')}</th>
            <th>{t('results.failedStep')}</th>
            <th>{t('results.manual')}</th>
            <th>{t('results.reason')}</th>
            <th>{t('results.action')}</th>
            <th>{t('results.finishedAt')}</th>
          </tr>
        </thead>
        <tbody>
          {results.map((result, resultIndex) => (
            <tr key={`${result.taskId}-${resultIndex}`}>
              <td>{result.index}</td>
              <td>{result.accountId}</td>
              <td>{formatSourceLabel(result.sourceName, result.sourceId)}</td>
              <td>{result.newObjectId || '-'}</td>
              <td>{result.status}</td>
              <td>{result.completedSteps || '-'}</td>
              <td>{result.failedStep || '-'}</td>
              <td>{result.manualReview ? t('common.yes') : t('common.no')}</td>
              <td>{result.errorMessage || '-'}</td>
              <td>{result.suggestedAction || '-'}</td>
              <td>{new Date(result.finishedAt).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </WorkspacePanelFrame>
  );
}

function formatSourceLabel(sourceName: string, sourceId: string): string {
  if (sourceName && !sourceId) {
    return sourceName;
  }
  return sourceName ? `${sourceName} / ${sourceId}` : sourceId;
}
