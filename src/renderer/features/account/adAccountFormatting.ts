import { formatObjectLevelLabel } from '../../../shared/displayLabels.js';
import type { AdAccountOption } from '../../../shared/types.js';

export function formatAdAccountLabel(account: AdAccountOption): string {
  const status = account.account_status === undefined || account.account_status === 1 ? '' : ` / 状态 ${account.account_status}`;
  const summary = [
    formatAccountObjectSummary(formatObjectLevelLabel('campaign'), account.campaignCount, account.campaignNames),
    formatAccountObjectSummary(formatObjectLevelLabel('adset'), account.adsetCount, account.adsetNames),
    formatAccountObjectSummary(formatObjectLevelLabel('ad'), account.adCount, account.adNames)
  ].filter(Boolean);
  return `${account.name || account.id} / ${account.id}${status}${summary.length > 0 ? ` / ${summary.join(' / ')}` : ''}`;
}

function formatAccountObjectSummary(label: string, count: number | undefined, names: string[] | undefined): string {
  if (count === undefined && (!names || names.length === 0)) {
    return '';
  }

  const objectCount = count ?? names?.length ?? 0;
  const objectNames = (names ?? []).map((name) => name.trim()).filter(Boolean).join('、');
  return `${label} ${objectCount}${objectNames ? `：${objectNames}` : ''}`;
}
