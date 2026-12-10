import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { APP_NAME, formatVersionLabel } from '../shared/appTitle.js';
import { CockpitPanel } from './features/cockpit/CockpitPanel.js';
import { WorkspaceArea } from './features/workspace/WorkspaceArea.js';
import { useAppController } from './hooks/useAppController.js';
import { changeUiLanguage, type UiLanguage } from './i18n/index.js';

export { WorkspacePanelFrame } from './components/WorkspacePanelFrame.js';
export { formatAdAccountPickerLabel,normalizeManualAdAccountId } from './features/account/AccountPicker.js';
export { AccountSummaryPanel } from './features/account/AccountSummaryPanel.js';
export { formatAdAccountLabel } from './features/account/adAccountFormatting.js';
export { normalizeManualSourceObjectId,SourceMappingEditor } from './features/account/SourceMappingEditor.js';
export { CopyObjectControls } from './features/copy/CopyObjectControls.js';
export { formatExecutionLogMessage } from './features/logs/LogPanel.js';
export { formatAdAccountQueryLogMessage,resolveNextAccountSelection } from './hooks/useAdAccounts.js';
export { formatAuthorizationModeLabel } from './hooks/useFacebookAuthorization.js';
export { formatProxyQueryLogMessage } from './hooks/useProxySettings.js';
export { formatSourceObjectQueryLogMessage } from './hooks/useSourceObjects.js';

export default function App() {
  const { cockpitProps, status, workspaceProps } = useAppController();
  const { t, i18n } = useTranslation();
  const language: UiLanguage = i18n.resolvedLanguage === 'en-US' ? 'en-US' : 'zh-CN';

  return (
    <main className="app-shell">
      <header className="titlebar">
        <div className="brand-line">
          <h1>{language === 'en-US' ? t('app.name') : APP_NAME}</h1>
          <span className="version-badge">{formatVersionLabel(__APP_VERSION__)}</span>
        </div>
        <div className="language-switch" role="group" aria-label={t('app.language')}>
          <button className={language === 'zh-CN' ? 'active' : ''} onClick={() => void changeUiLanguage('zh-CN')}>中文</button>
          <button className={language === 'en-US' ? 'active' : ''} onClick={() => void changeUiLanguage('en-US')}>English</button>
        </div>
      </header>

      <section className="cockpit">
        <CockpitPanel {...cockpitProps} />
        <WorkspaceArea {...workspaceProps} />
      </section>

      <footer className="statusbar">
        <span>{t('app.status')}</span>
        <strong>{language === 'en-US' ? translateRendererStatus(status, t) : status}</strong>
      </footer>
    </main>
  );
}

export function translateRendererStatus(
  status: string,
  t: TFunction
): string {
  if (status === '等待配置') {
    return t('status.waiting');
  }
  const executionSummary = /^执行完成：成功 (\d+)，失败 (\d+)，跳过 (\d+)(?:，已创建待处理 (\d+))?$/.exec(status);
  if (executionSummary) {
    const [, success, failed, skipped, partialSuccess] = executionSummary;
    return t(partialSuccess === undefined ? 'status.executionSummary' : 'status.executionSummaryWithPartial', {
      success: Number(success),
      failed: Number(failed),
      skipped: Number(skipped),
      partialSuccess: Number(partialSuccess ?? 0)
    });
  }
  if (/失败|错误/.test(status)) {
    return t('status.genericFailure');
  }
  if (/正在|等待|停止中|处理中/.test(status)) {
    return t('status.working');
  }
  if (/请先|需要|未配置|没有|暂无|未查询/.test(status)) {
    return t('status.actionRequired');
  }
  if (/已|成功|完成|通过/.test(status)) {
    return t('status.completed');
  }
  return status;
}
