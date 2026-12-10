import type { CreatedResultsCopySummary } from './applyCreatedResultsToCopy.js';
import { useTranslation } from 'react-i18next';

export function CreatedResultsCopyAction({
  summary,
  disabled,
  onApply
}: {
  summary: CreatedResultsCopySummary;
  disabled: boolean;
  onApply(): void;
}) {
  const { t } = useTranslation();
  const summaryLabel = summary.accountCount === 0
    ? t('copyResults.empty')
    : summary.accountCount === 1
      ? t('copyResults.one', { id: summary.firstObjectId })
      : t('copyResults.many', { count: summary.accountCount });
  return (
    <div className="created-results-copy-action">
      <button type="button" onClick={onApply} disabled={disabled || summary.accountCount === 0}>
        {t('copyResults.apply')}
      </button>
      <span>{summaryLabel}</span>
    </div>
  );
}
