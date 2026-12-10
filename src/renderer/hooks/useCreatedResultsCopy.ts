import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { AutomationConfig, TaskResult } from '../../shared/types.js';
import {
  buildCreatedResultsCopyPatch,
  buildCreatedResultsCopySummary
} from '../features/cockpit/applyCreatedResultsToCopy.js';

interface UseCreatedResultsCopyOptions {
  results: TaskResult[];
  setConfig: Dispatch<SetStateAction<AutomationConfig>>;
  setStatus(message: string): void;
  isCockpitLocked(): boolean;
  recordUserAction(action: string, details?: Record<string, unknown>): void;
}

export function useCreatedResultsCopy({
  results,
  setConfig,
  setStatus,
  isCockpitLocked,
  recordUserAction
}: UseCreatedResultsCopyOptions) {
  const [createdResultsForCopy, setCreatedResultsForCopy] = useState<TaskResult[]>([]);
  const createdResultsCopySummary = buildCreatedResultsCopySummary(createdResultsForCopy);

  useEffect(() => {
    if (results.some((result) => result.accountId.trim() && result.newObjectId.trim())) {
      setCreatedResultsForCopy(results);
    }
  }, [results]);

  function applyCreatedResultsToCopy() {
    if (isCockpitLocked()) {
      return;
    }

    const application = buildCreatedResultsCopyPatch(createdResultsForCopy);
    if (!application) {
      setStatus('暂无创建结果可带入复制');
      return;
    }

    setConfig((current) => ({ ...current, ...application.patch }));
    recordUserAction('apply-created-results-to-copy', {
      appliedAccountCount: application.appliedAccountCount,
      createdResultCount: application.createdResultCount,
      firstObjectId: application.firstObjectId
    });
    setStatus(`已带入 ${application.appliedAccountCount} 个账户的创建结果，可继续配置复制数量并执行`);
  }

  return {
    applyCreatedResultsToCopy,
    createdResultsCopySummary
  };
}
