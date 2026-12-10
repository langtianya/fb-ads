import type { ReactNode } from 'react';
import type { AdAccountOption } from '../../shared/types.js';
import { AccountSummaryPanel } from '../features/account/AccountSummaryPanel.js';

export function WorkspacePanelFrame({
  accounts,
  selectedIds,
  showAccountOverview,
  assetSummaryLoadingAccountId = '',
  bodyClassName = '',
  children
}: {
  accounts: AdAccountOption[];
  selectedIds: string[];
  showAccountOverview: boolean;
  assetSummaryLoadingAccountId?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  const canShowAccountOverview = showAccountOverview && accounts.length > 0;
  const className = canShowAccountOverview
    ? 'workspace-content-body account-overview-body'
    : `workspace-content-body${bodyClassName ? ` ${bodyClassName}` : ''}`;

  return (
    <div className="panel workspace-content-panel">
      <div className={className}>
        {canShowAccountOverview ? <AccountSummaryPanel accounts={accounts} selectedIds={selectedIds} loadingAccountId={assetSummaryLoadingAccountId} /> : children}
      </div>
    </div>
  );
}
