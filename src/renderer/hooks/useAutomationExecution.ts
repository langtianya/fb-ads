import { useEffect, useMemo, useState } from 'react';
import type {
  AutomationConfig,
  ExecutionLogEntry,
  ExecutionReport,
  MetaPreflightReport,
  TaskPreview
} from '../../shared/types.js';
import {
  buildWorkspaceTabs,
  buildWorkspaceToolbarActions,
  type WorkspaceToolbarAction
} from '../workspaceToolbarUi.js';

export const EMPTY_EXECUTION_REPORT: ExecutionReport = {
  logs: [],
  results: [],
  summary: { total: 0, success: 0, failed: 0, skipped: 0, partialSuccess: 0, manualReview: 0 }
};

export interface UseAutomationExecutionOptions {
  config: AutomationConfig;
  sourceObjectsReady: boolean;

  setStatus(message: string): void;
}

export function useAutomationExecution({
  config,
  sourceObjectsReady,

  setStatus
}: UseAutomationExecutionOptions) {
  const [preview, setPreview] = useState<TaskPreview | null>(null);
  const [preflight, setPreflight] = useState<MetaPreflightReport | null>(null);
  const [report, setReport] = useState<ExecutionReport>(EMPTY_EXECUTION_REPORT);
  const [busy, setBusy] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [activeTab, setActiveTab] = useState<ReturnType<typeof buildWorkspaceTabs>[number]['value']>('preview');

  const logs = useMemo<ExecutionLogEntry[]>(() => {
    if (report.logs.length > 0) {
      return report.logs;
    }
    return [
      {
        id: 'initial-log',
        timestamp: new Date().toISOString(),
        level: 'info',
        message: '本地程序已启动'
      }
    ];
  }, [report.logs]);

  const workspaceTabs = buildWorkspaceTabs();
  const workspaceActions = buildWorkspaceToolbarActions({
    activeTab,
    executing,
    stopping,
    hasResults: report.results.length > 0
  });

  useEffect(() => {
    if (!workspaceTabs.some((tab) => tab.value === activeTab)) {
      setActiveTab('preview');
    }
  }, [activeTab]);

  useEffect(() => {
    return window.fbAdsAutomation.onExecutionLog((log) => {
      setReport((current) => ({
        ...current,
        logs: mergeExecutionLogs(current.logs, [log])
      }));
      if (log.waitUntil) {
        setStatus('Meta API 内部节流等待中');
      }
    });
  }, [setStatus]);

  function appendExecutionLog(level: ExecutionLogEntry['level'], message: string) {
    setReport((current) => ({
      ...current,
      logs: mergeExecutionLogs(current.logs, [buildUiExecutionLog(current.logs, level, message)])
    }));
  }

  function appendExecutionLogs(logs: ExecutionLogEntry[]) {
    if (logs.length === 0) {
      return;
    }
    setReport((current) => ({
      ...current,
      logs: mergeExecutionLogs(current.logs, logs)
    }));
  }

  function resetExecutionState(options: { preserveLogs?: boolean } = { preserveLogs: true }) {
    setPreview(null);
    setPreflight(null);
    if (options.preserveLogs !== false) {
      setReport((current) => ({ ...EMPTY_EXECUTION_REPORT, logs: current.logs, results: current.results, summary: current.summary }));
      return;
    }
    setReport((current) => ({ ...EMPTY_EXECUTION_REPORT, results: current.results, summary: current.summary }));
  }

  async function createPreview() {
    setBusy(true);
    setReport((current) => ({ ...EMPTY_EXECUTION_REPORT, logs: current.logs, results: current.results, summary: current.summary }));
    setStatus('正在生成预览');
    try {
      const nextPreview = await window.fbAdsAutomation.createPreview(config);
      setPreview(nextPreview);
      setActiveTab('preview');
      const hasBlockingErrors = nextPreview.validationErrors.some((error) => error.severity !== 'warning');
      setStatus(hasBlockingErrors
        ? '配置需要修正'
        : nextPreview.validationErrors.length > 0
          ? `已生成 ${nextPreview.summary.total} 条预览，存在警告`
          : `已生成 ${nextPreview.summary.total} 条预览`);
    } finally {
      setBusy(false);
    }
  }

  async function execute() {
    setBusy(true);
    setStopping(false);
    setStatus('正在校验配置');
    try {
      const validationErrors = await window.fbAdsAutomation.validateExecution(config);
      const blockingErrors = validationErrors.filter((error) => error.severity !== 'warning');
      const warnings = validationErrors.filter((error) => error.severity === 'warning');
      if (blockingErrors.length > 0) {
        setPreview({
          tasks: [],
          summary: { total: 0, batchCount: 0, firstStartTime: '', lastStartTime: '' },
          validationErrors
        });
        setActiveTab('preview');
        const userNameError = blockingErrors.find(error => error.message.includes('Excel 没有用户名称'));
        setStatus(userNameError ? `配置错误：${userNameError.message}` : '配置需要修正');
        return;
      }
      if (warnings.length > 0) {
        setPreview({
          tasks: [],
          summary: { total: 0, batchCount: 0, firstStartTime: '', lastStartTime: '' },
          validationErrors: warnings
        });
        setActiveTab('preview');
        if (!window.confirm(`当前配置存在 ${warnings.length} 项警告，仍要继续运行吗？\n\n${warnings.map((warning) => warning.message).join('\n')}`)) {
          setStatus('已取消执行');
          return;
        }
      }
      setExecuting(true);
      setActiveTab('logs');
      setStatus('正在执行');
      let response = await window.fbAdsAutomation.execute(config, warnings.length > 0);
      if (response.warningConfirmationRequired) {
        const runtimeWarnings = response.validationErrors.filter((error) => error.severity === 'warning');
        setPreview({
          tasks: [],
          summary: { total: 0, batchCount: 0, firstStartTime: '', lastStartTime: '' },
          validationErrors: runtimeWarnings
        });
        setActiveTab('preview');
        if (!window.confirm(`当前配置存在 ${runtimeWarnings.length} 项警告，仍要继续运行吗？\n\n${runtimeWarnings.map((warning) => warning.message).join('\n')}`)) {
          setStatus('已取消执行');
          return;
        }
        setStatus('已确认警告，正在执行');
        response = await window.fbAdsAutomation.execute(config, true);
      }
      if (response.validationErrors.some((error) => error.severity !== 'warning')) {
        setPreview({
          tasks: [],
          summary: { total: 0, batchCount: 0, firstStartTime: '', lastStartTime: '' },
          validationErrors: response.validationErrors
        });
        setActiveTab('preview');
        const userNameError = response.validationErrors.find(error => error.message.includes('Excel 没有用户名称'));
        setStatus(userNameError ? `配置错误：${userNameError.message}` : '配置需要修正');
        return;
      }

      setReport((current) => ({
        logs: mergeExecutionLogs(current.logs, response.logs),
        results: [...current.results, ...response.results],
        summary: mergeExecutionSummaries(current.summary, response.summary)
      }));
      // If an Excel workbook is currently imported, ordinary cockpit execution
      // also writes matching account rows back to that workbook.
      try {
        const writeback = await window.fbAdsAutomation.writebackCurrentExcel(response.results, config);
        if (writeback?.error) setStatus(`执行完成，但 Excel 回写失败：${writeback.error}`);
      } catch (error) {
        // Excel locking or external edits must not turn a completed Meta run
        // into a failed ad execution; surface the writeback problem clearly.
        setStatus(`执行完成，但 Excel 回写失败：${error instanceof Error ? error.message : String(error)}`);
      }
      setActiveTab('results');
      setStatus(formatExecutionSummaryStatus(response.summary));
    } finally {
      setBusy(false);
      setExecuting(false);
      setStopping(false);
    }
  }

  async function stopExecution() {
    if (!executing || stopping) {
      return;
    }

    setStopping(true);
    setStatus('正在安全停止，当前任务结束后停止');
    try {
      const response = await window.fbAdsAutomation.stopExecution();
      if (!response.stopped) {
        setStopping(false);
        setStatus('当前没有正在执行的任务');
        return;
      }

      setStatus(response.alreadyRequested ? '安全停止已在处理中' : '已请求安全停止，当前任务结束后停止');
    } catch (error) {
      setStopping(false);
      setStatus(`停止请求失败：${readErrorMessage(error)}`);
    }
  }

  async function runPreflight() {
    setBusy(true);
    setStatus('正在检查 Meta 连接');
    try {
      const nextPreflight = await window.fbAdsAutomation.runPreflight(config);
      setPreflight(nextPreflight);
      setStatus(nextPreflight.ok ? '连接检查通过' : `连接检查失败 ${nextPreflight.summary.failed} 项`);
    } finally {
      setBusy(false);
    }
  }

  function runWorkspaceAction(actionId: WorkspaceToolbarAction['id']) {
    if (actionId === 'preview') {
      void createPreview();
      return;
    }

    if (actionId === 'check') {
      void runPreflight();
      return;
    }

    if (actionId === 'start') {
      void execute();
      return;
    }

    if (actionId === 'stop') {
      void stopExecution();
      return;
    }

    void exportResults();
  }

  function isWorkspaceActionDisabled(actionId: WorkspaceToolbarAction['id']): boolean {
    if (actionId === 'preview' || actionId === 'check') {
      return busy;
    }

    if (actionId === 'start') {
      return busy || !sourceObjectsReady;
    }

    if (actionId === 'stop') {
      return !executing || stopping;
    }

    return busy || report.results.length === 0;
  }

  async function exportResults() {
    if (report.results.length === 0) {
      setStatus('没有可导出的结果');
      return;
    }

    const response = await window.fbAdsAutomation.exportResults('xlsx', report.results);
    setStatus(response.canceled ? '已取消导出' : `已导出：${response.filePath}`);
  }

  return {
    activeTab,
    appendExecutionLog,
    appendExecutionLogs,
    busy,
    executing,
    isWorkspaceActionDisabled,
    logs,
    preview,
    report,
    resetExecutionState,
    runWorkspaceAction,
    setActiveTab,
    setBusy,
    stopping,
    workspaceActions,
    workspaceTabs
  };
}

function buildUiExecutionLog(
  currentLogs: ExecutionLogEntry[],
  level: ExecutionLogEntry['level'],
  message: string
): ExecutionLogEntry {
  const timestamp = new Date().toISOString();
  return {
    id: `ui-log-${timestamp}-${currentLogs.length + 1}`,
    timestamp,
    level,
    message
  };
}

function formatExecutionSummaryStatus(summary: ExecutionReport['summary']): string {
  const base = `执行完成：成功 ${summary.success}，失败 ${summary.failed}，跳过 ${summary.skipped}`;
  if (summary.partialSuccess === 0) {
    return base;
  }

  return `${base}，已创建待处理 ${summary.partialSuccess}`;
}

function mergeExecutionSummaries(
  current: ExecutionReport['summary'],
  next: ExecutionReport['summary']
): ExecutionReport['summary'] {
  return {
    total: current.total + next.total,
    success: current.success + next.success,
    failed: current.failed + next.failed,
    skipped: current.skipped + next.skipped,
    partialSuccess: current.partialSuccess + next.partialSuccess,
    manualReview: current.manualReview + next.manualReview
  };
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : '未知错误';
}

function mergeExecutionLogs(currentLogs: ExecutionLogEntry[], nextLogs: ExecutionLogEntry[]): ExecutionLogEntry[] {
  const byId = new Map<string, ExecutionLogEntry>();
  for (const log of [...currentLogs, ...nextLogs]) {
    byId.set(log.id, log);
  }

  return Array.from(byId.values()).sort((left, right) => {
    const timestampDiff = new Date(left.timestamp).getTime() - new Date(right.timestamp).getTime();
    return timestampDiff || left.id.localeCompare(right.id);
  });
}
