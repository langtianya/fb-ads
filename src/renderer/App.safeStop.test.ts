import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('renderer safe stop controls', () => {
  it('renders a stop button wired to the stopExecution api', () => {
    const appSource = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    const controllerSource = readFileSync(new URL('./hooks/useAppController.ts', import.meta.url), 'utf8');
    const automationExecutionSource = readFileSync(new URL('./hooks/useAutomationExecution.ts', import.meta.url), 'utf8');
    const toolbarSource = readFileSync(new URL('./workspaceToolbarUi.ts', import.meta.url), 'utf8');
    const workspaceAreaSource = readFileSync(new URL('./features/workspace/WorkspaceArea.tsx', import.meta.url), 'utf8');

    expect(automationExecutionSource).toContain('const [stopping, setStopping] = useState(false);');
    expect(automationExecutionSource).toContain('async function stopExecution()');
    expect(automationExecutionSource).toContain('window.fbAdsAutomation.stopExecution()');
    expect(automationExecutionSource).toContain("if (actionId === 'stop') {");
    expect(automationExecutionSource).toContain('void stopExecution();');
    expect(controllerSource).toContain('runWorkspaceAction(actionId);');
    expect(appSource).toContain('<WorkspaceArea {...workspaceProps} />');
    expect(workspaceAreaSource).toContain('onClick={() => onAction(action.id)}');
    expect(toolbarSource).toContain("stopping ? '停止中...' : '停止'");
  });

  it('locks cockpit configuration during execution while keeping workspace tabs switchable', () => {
    const controllerSource = readFileSync(new URL('./hooks/useAppController.ts', import.meta.url), 'utf8');
    const cockpitSource = readFileSync(new URL('./features/cockpit/CockpitPanel.tsx', import.meta.url), 'utf8');
    const workspaceAreaSource = readFileSync(new URL('./features/workspace/WorkspaceArea.tsx', import.meta.url), 'utf8');

    expect(controllerSource).toContain('const cockpitLocked = executing;');
    expect(cockpitSource).toContain('{cockpitLocked ? <div className="config-lock-overlay" aria-hidden="true" /> : null}');
    expect(controllerSource).toContain('if (cockpitLocked) {');
    expect(controllerSource).toContain("setStatus('任务执行中，左侧驾驶舱已锁定');");
    expect(workspaceAreaSource).toContain('{visibleTabs.map((tab) => (');
    expect(workspaceAreaSource).toContain("className={activeTab === tab.value ? 'active' : ''}");
    expect(workspaceAreaSource).toContain('onClick={() => onTabChange(tab.value)}');
    expect(workspaceAreaSource).not.toContain('onClick={() => onTabChange(tab.value)} disabled');
  });

  it('records front-end-only authorization and manual copy actions to the file logger', () => {
    const controllerSource = readFileSync(new URL('./hooks/useAppController.ts', import.meta.url), 'utf8');
    const facebookAuthorizationSource = readFileSync(new URL('./hooks/useFacebookAuthorization.ts', import.meta.url), 'utf8');
    const sourceObjectsSource = readFileSync(new URL('./hooks/useSourceObjects.ts', import.meta.url), 'utf8');

    expect(controllerSource).toContain('function recordUserAction(');
    expect(controllerSource).toContain('window.fbAdsAutomation.logUserAction({ action, details })');
    expect(facebookAuthorizationSource).toContain("recordUserAction('选择授权方式'");
    expect(facebookAuthorizationSource).toContain('authorizationModeLabel: formatAuthorizationModeLabel(authorizationMode)');
    expect(facebookAuthorizationSource).toContain("recordUserAction('复制网页登录授权链接'");
    expect(sourceObjectsSource).toContain("recordUserAction('源对象查询未开始'");
    expect(facebookAuthorizationSource).toContain('function formatAuthorizationModeLabel');
  });

  it('preserves logs on cockpit config changes and clears them when execution starts', () => {
    const controllerSource = readFileSync(new URL('./hooks/useAppController.ts', import.meta.url), 'utf8');
    const configProfilesSource = readFileSync(new URL('./hooks/useConfigProfiles.ts', import.meta.url), 'utf8');
    const automationExecutionSource = readFileSync(new URL('./hooks/useAutomationExecution.ts', import.meta.url), 'utf8');
    const createPreviewSource = automationExecutionSource.slice(
      automationExecutionSource.indexOf('async function createPreview()'),
      automationExecutionSource.indexOf('async function execute()')
    );
    const executeSource = automationExecutionSource.slice(
      automationExecutionSource.indexOf('async function execute()'),
      automationExecutionSource.indexOf('async function stopExecution()')
    );

    expect(controllerSource).toContain('function resetCurrentExecutionState(options?: { preserveLogs?: boolean })');
    expect(controllerSource).toContain('resetExecutionState(options);');
    expect(automationExecutionSource).toContain(
      'function resetExecutionState(options: { preserveLogs?: boolean } = { preserveLogs: true })'
    );
    expect(automationExecutionSource).toContain('if (options.preserveLogs !== false) {');
    expect(configProfilesSource).toContain('resetExecutionState({ preserveLogs: true });');
    expect(createPreviewSource).toContain('logs: current.logs');
    expect(createPreviewSource).not.toContain('setReport(EMPTY_EXECUTION_REPORT);');
    expect(executeSource).not.toContain('setReport(EMPTY_EXECUTION_REPORT);');
    expect(executeSource).toContain('results: [...current.results, ...response.results]');
    expect(executeSource.indexOf('setReport(EMPTY_EXECUTION_REPORT);'))
      .toBeLessThan(executeSource.indexOf('setActiveTab(\'logs\');'));
  });

  it('makes the rule condition add button actionable without the extra options button', () => {
    const source = readFileSync(new URL('./features/rules/RuleTemplateFrame.tsx', import.meta.url), 'utf8');

    expect(source).not.toContain('className="rule-icon-button"');
    expect(source).not.toContain('aria-label="更多条件选项"');
    expect(source).toContain('function addCondition()');
    expect(source).toContain('addRuleConditionJson(frame.advanced.conditionsJson, conditionDraft)');
    expect(source).toContain('function editCondition(index: number, condition: RuleConditionDraft)');
    expect(source).toContain('function applyCondition()');
    expect(source).toContain('updateRuleConditionJson(frame.advanced.conditionsJson, editingConditionIndex, conditionDraft)');
    expect(source).toContain("editingConditionIndex === null ? t('rules.add') : t('rules.apply')");
    expect(source).toContain('function removeCondition(index: number)');
    expect(source).toContain('removeRuleConditionJson(frame.advanced.conditionsJson, index)');
    expect(source).toContain('className="rule-condition-chips"');
    expect(source).toContain('className="rule-condition-chip-edit"');
    expect(source).toContain('formatRuleConditionChip(condition)');
    expect(source).toContain('className="rule-add-button"');
    expect(source).toContain('onClick={editingConditionIndex === null ? addCondition : applyCondition}');
    expect(source).not.toContain('className="rule-add-button" disabled');
  });

  it('binds the custom rule action dropdown to Meta API action JSON and notification recipients', () => {
    const source = readFileSync(new URL('./features/rules/RuleTemplateFrame.tsx', import.meta.url), 'utf8');

    expect(source).toContain('buildRuleActionJson');
    expect(source).toContain('function changeRuleAction(selectedAction: string)');
    expect(source).toContain('actionJson: buildRuleActionJson(selectedAction)');
    expect(source).toContain('value={frame.action}');
    expect(source).toContain('onChange={changeRuleAction}');
    expect(source).not.toContain("frame.action === 'send_notification'");
    expect(source).toContain('className="rule-notification-block"');
    expect(source).toContain('{frame.notification.recipientName}');

    const advancedPanelIndex = source.indexOf('className="rule-advanced-panel"');
    const notificationIndex = source.indexOf('className="rule-notification-block"');
    const footerIndex = source.indexOf('className="rule-frame-footer"');
    expect(advancedPanelIndex).toBeGreaterThan(-1);
    expect(notificationIndex).toBeGreaterThan(advancedPanelIndex);
    expect(footerIndex).toBeGreaterThan(notificationIndex);
  });
});
