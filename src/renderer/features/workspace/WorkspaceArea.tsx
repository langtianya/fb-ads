import type {
  AdAccountOption,
  BusinessPortfolio,
  CustomMetaApiRequest,
  ExecutionLogEntry,
  ExecutionReport,
  ExternalGraphApiStatus,
  FacebookOAuthStatus,
  FacebookPageAsset,
  FacebookPageDetails,
  MetaApiDebugEntry,
  TaskPreview
} from '../../../shared/types.js';
import { MetricStrip } from '../../components/Metrics.js';
import type { WorkspaceTab, WorkspaceToolbarAction, WorkspaceToolbarTab } from '../../workspaceToolbarUi.js';
import { WorkspaceContentPanel } from './WorkspaceContentPanel.js';
import { useTranslation } from 'react-i18next';
import { translateWorkspaceTabs, translateWorkspaceToolbarActions } from '../../workspaceToolbarUi.js';
import type { BusinessQueryError } from '../../hooks/useBusinesses.js';
import type { PageDetailsQueryError, PageQueryError } from '../../hooks/usePages.js';

export function WorkspaceArea({
  accounts,
  assetSummaryLoadingAccountId,
  businesses,
  businessesError,
  businessesLoaded,
  pages,
  pagesError,
  pagesLoaded,
  selectedPageId,
  pageDetails,
  pageDetailsError,
  pageDetailsLoadingPageId,
  facebookAuthorizationStatus,
  facebookUserId,
  facebookUserName,
  activeTab,
  logs,
  preview,
  report,
  metaApiDebugEntries,
  externalGraphApiStatus,
  selectedIds,
  tabs,
  actions,
  isActionDisabled,
  onAction,
  onTabChange,
  onClearMetaApiDebugEntries,
  onSendCustomMetaApiRequest,
  onLoadPageDetails,
  onSelectPage
}: {
  accounts: AdAccountOption[];
  assetSummaryLoadingAccountId: string;
  businesses: BusinessPortfolio[];
  businessesError: BusinessQueryError | null;
  businessesLoaded: boolean;
  pages: FacebookPageAsset[];
  pagesError: PageQueryError | null;
  pagesLoaded: boolean;
  selectedPageId: string;
  pageDetails: FacebookPageDetails | null;
  pageDetailsError: PageDetailsQueryError | null;
  pageDetailsLoadingPageId: string;
  facebookAuthorizationStatus: FacebookOAuthStatus;
  facebookUserId: string;
  facebookUserName: string;
  activeTab: WorkspaceTab;
  logs: ExecutionLogEntry[];
  preview: TaskPreview | null;
  report: ExecutionReport;
  metaApiDebugEntries: MetaApiDebugEntry[];
  externalGraphApiStatus: ExternalGraphApiStatus;
  selectedIds: string[];
  tabs: WorkspaceToolbarTab[];
  actions: WorkspaceToolbarAction[];
  isActionDisabled(actionId: WorkspaceToolbarAction['id']): boolean;
  onAction(actionId: WorkspaceToolbarAction['id']): void;
  onTabChange(tab: WorkspaceTab): void;
  onClearMetaApiDebugEntries(): void;
  onSendCustomMetaApiRequest(request: CustomMetaApiRequest): Promise<void>;
  onLoadPageDetails(pageId: string): void;
  onSelectPage(pageId: string): void;
}) {
  const { t } = useTranslation();
  const visibleTabs = translateWorkspaceTabs(tabs, t);
  const visibleActions = translateWorkspaceToolbarActions(actions, t);
  return (
    <section className="workspace">
      <div className="toolbar">
        <div className="tabs" role="tablist">
          {visibleTabs.map((tab) => (
            <button
              key={tab.value}
              className={activeTab === tab.value ? 'active' : ''}
              onClick={() => onTabChange(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="toolbar-actions">
          {visibleActions.filter((action) => action.visible).map((action) => (
            <button
              key={action.id}
              className={action.variant ?? ''}
              onClick={() => onAction(action.id)}
              disabled={isActionDisabled(action.id)}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      <MetricStrip preview={preview} report={report} />

      <WorkspaceContentPanel
        activeTab={activeTab}
        accounts={accounts}
        assetSummaryLoadingAccountId={assetSummaryLoadingAccountId}
        businesses={businesses}
        businessesError={businessesError}
        businessesLoaded={businessesLoaded}
        pages={pages}
        pagesError={pagesError}
        pagesLoaded={pagesLoaded}
        selectedPageId={selectedPageId}
        pageDetails={pageDetails}
        pageDetailsError={pageDetailsError}
        pageDetailsLoadingPageId={pageDetailsLoadingPageId}
        facebookAuthorizationStatus={facebookAuthorizationStatus}
        facebookUserId={facebookUserId}
        facebookUserName={facebookUserName}
        selectedIds={selectedIds}
        preview={preview}
        logs={logs}
        results={report.results}
        metaApiDebugEntries={metaApiDebugEntries}
        externalGraphApiStatus={externalGraphApiStatus}
        onClearMetaApiDebugEntries={onClearMetaApiDebugEntries}
        onSendCustomMetaApiRequest={onSendCustomMetaApiRequest}
        onLoadPageDetails={onLoadPageDetails}
        onSelectPage={onSelectPage}
      />
    </section>
  );
}
