import type { AdAccountOption, BusinessPortfolio, CustomMetaApiRequest, ExecutionLogEntry, ExternalGraphApiStatus, FacebookOAuthStatus, FacebookPageAsset, FacebookPageDetails, MetaApiDebugEntry, TaskPreview, TaskResult } from '../../../shared/types.js';
import { WorkspacePanelFrame } from '../../components/WorkspacePanelFrame.js';
import type { WorkspaceTab } from '../../workspaceToolbarUi.js';
import { LogPanel } from '../logs/LogPanel.js';
import { PreviewPanel } from '../preview/PreviewPanel.js';
import { ResultsPanel } from '../results/ResultsPanel.js';
import { useTranslation } from 'react-i18next';
import { MetaApiDebugPanel } from '../apiDebug/MetaApiDebugPanel.js';
import { BusinessAssetsPanel } from '../business/BusinessAssetsPanel.js';
import type { BusinessQueryError } from '../../hooks/useBusinesses.js';
import { PageAssetsPanel } from '../pages/PageAssetsPanel.js';
import type { PageDetailsQueryError, PageQueryError } from '../../hooks/usePages.js';

export function WorkspaceContentPanel({
  activeTab,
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
  selectedIds,
  preview,
  logs,
  results,
  metaApiDebugEntries,
  externalGraphApiStatus,
  onClearMetaApiDebugEntries,
  onSendCustomMetaApiRequest,
  onLoadPageDetails,
  onSelectPage
}: {
  activeTab: WorkspaceTab;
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
  selectedIds: string[];
  preview: TaskPreview | null;
  logs: ExecutionLogEntry[];
  results: TaskResult[];
  metaApiDebugEntries: MetaApiDebugEntry[];
  externalGraphApiStatus: ExternalGraphApiStatus;
  onClearMetaApiDebugEntries(): void;
  onSendCustomMetaApiRequest(request: CustomMetaApiRequest): Promise<void>;
  onLoadPageDetails(pageId: string): void;
  onSelectPage(pageId: string): void;
}) {
  const { t } = useTranslation();
  if (activeTab === 'businesses') {
    return (
      <WorkspacePanelFrame accounts={accounts} selectedIds={selectedIds} showAccountOverview={false} bodyClassName="business-assets-body">
        <BusinessAssetsPanel
          businesses={businesses}
          businessesError={businessesError}
          businessesLoaded={businessesLoaded}
          facebookAuthorizationStatus={facebookAuthorizationStatus}
          facebookUserId={facebookUserId}
          facebookUserName={facebookUserName}
        />
      </WorkspacePanelFrame>
    );
  }

  if (activeTab === 'pages') {
    return (
      <WorkspacePanelFrame accounts={accounts} selectedIds={selectedIds} showAccountOverview={false} bodyClassName="business-assets-body">
        <PageAssetsPanel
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
          onLoadPageDetails={onLoadPageDetails}
          onSelectPage={onSelectPage}
        />
      </WorkspacePanelFrame>
    );
  }

  if (activeTab === 'accounts') {
    return (
      <WorkspacePanelFrame accounts={accounts} selectedIds={selectedIds} showAccountOverview={true} assetSummaryLoadingAccountId={assetSummaryLoadingAccountId} bodyClassName="empty-state">
        <span>{t('workspace.queryAccountsFirst')}</span>
      </WorkspacePanelFrame>
    );
  }

  if (activeTab === 'logs') {
    return (
      <LogPanel
        accounts={accounts}
        selectedIds={selectedIds}
        logs={logs}
      />
    );
  }

  if (activeTab === 'results') {
    return (
      <ResultsPanel
        accounts={accounts}
        selectedIds={selectedIds}
        results={results}
      />
    );
  }

  if (activeTab === 'api') {
    return (
      <MetaApiDebugPanel
        accounts={accounts}
        selectedIds={selectedIds}
        entries={metaApiDebugEntries}
        externalStatus={externalGraphApiStatus}
        onClear={onClearMetaApiDebugEntries}
        onSend={onSendCustomMetaApiRequest}
      />
    );
  }

  if (activeTab === 'rules') {
    return (
      <WorkspacePanelFrame accounts={accounts} selectedIds={selectedIds} showAccountOverview={false} bodyClassName="empty-state">
        <span>{t('workspace.rulesPending')}</span>
      </WorkspacePanelFrame>
    );
  }

  return (
    <PreviewPanel
      accounts={accounts}
      selectedIds={selectedIds}
      preview={preview}
    />
  );
}
