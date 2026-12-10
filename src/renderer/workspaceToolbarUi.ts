export type WorkspaceTab = 'preview' | 'logs' | 'results' | 'api' | 'businesses' | 'pages' | 'accounts' | 'rules';

export interface WorkspaceToolbarTab {
  label: string;
  value: WorkspaceTab;
}

export interface WorkspaceToolbarAction {
  id: 'preview' | 'check' | 'start' | 'stop' | 'export';
  label: string;
  visible: boolean;
  variant?: 'primary' | 'danger';
}

export interface WorkspaceToolbarActionState {
  activeTab: WorkspaceTab;
  executing: boolean;
  stopping: boolean;
  hasResults: boolean;
}

export function buildWorkspaceTabs(): WorkspaceToolbarTab[] {
  const tabs: WorkspaceToolbarTab[] = [
    { label: '预览', value: 'preview' },
    { label: '日志', value: 'logs' },
    { label: '结果', value: 'results' },
    { label: '自动规则', value: 'rules' },
    { label: 'API', value: 'api' },
    { label: '商务资产', value: 'businesses' },
    { label: '公共主页', value: 'pages' },
    { label: '广告账户', value: 'accounts' }
  ];

  return tabs;
}

export function translateWorkspaceTabs(
  tabs: WorkspaceToolbarTab[],
  t: (key: string) => string
): WorkspaceToolbarTab[] {
  return tabs.map((tab) => ({ ...tab, label: t(`workspace.${tab.value}`) }));
}

export function translateWorkspaceToolbarActions(
  actions: WorkspaceToolbarAction[],
  t: (key: string) => string
): WorkspaceToolbarAction[] {
  return actions.map((action) => ({
    ...action,
    label: t(action.id === 'stop' && action.label === '停止中...'
      ? 'workspace.stopping'
      : `workspace.${action.id}`)
  }));
}

export function buildWorkspaceToolbarActions(state: WorkspaceToolbarActionState): WorkspaceToolbarAction[] {
  return [
    { id: 'preview', label: '预览', visible: true },
    { id: 'check', label: '检查', visible: true },
    { id: 'start', label: '开始', visible: true, variant: 'primary' },
    { id: 'stop', label: state.stopping ? '停止中...' : '停止', visible: true, variant: 'danger' },
    { id: 'export', label: '导出', visible: true }
  ];
}
