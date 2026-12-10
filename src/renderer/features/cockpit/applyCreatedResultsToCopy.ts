import type { AutomationConfig, TaskResult } from '../../../shared/types.js';

export interface CreatedResultsCopySummary {
  accountCount: number;
  createdResultCount: number;
  firstObjectId: string;
  label: string;
}

export interface CreatedResultsCopyApplication {
  appliedAccountCount: number;
  createdResultCount: number;
  firstObjectId: string;
  patch: Partial<AutomationConfig>;
}

export function buildCreatedResultsCopySummary(_results: TaskResult[]): CreatedResultsCopySummary {
  const createdResults = collectCreatedResults(_results);
  const firstObjectId = createdResults[0]?.newObjectId ?? '';
  const accountCount = createdResults.length;
  const createdResultCount = countCreatedResults(_results);

  return {
    accountCount,
    createdResultCount,
    firstObjectId,
    label: formatCreatedResultsCopyLabel(accountCount, firstObjectId)
  };
}

export function buildCreatedResultsCopyPatch(results: TaskResult[]): CreatedResultsCopyApplication | null {
  const createdResults = collectCreatedResults(results);
  const firstResult = createdResults[0];
  if (!firstResult) {
    return null;
  }

  const sourceIdsByAccount = Object.fromEntries(
    createdResults.map((result) => [result.accountId, result.newObjectId])
  );
  const sourceNamesByAccount = Object.fromEntries(
    createdResults.map((result) => [result.accountId, result.sourceName])
  );
  const targetAccountIds = createdResults.map((result) => result.accountId);

  return {
    appliedAccountCount: createdResults.length,
    createdResultCount: countCreatedResults(results),
    firstObjectId: firstResult.newObjectId,
    patch: {
      operationMode: 'copy',
      accountId: firstResult.accountId,
      targetAccountIds,
      sourceType: 'campaign',
      sourceName: firstResult.sourceName,
      sourceId: firstResult.newObjectId,
      sourceNamesByAccount,
      sourceIdsByAccount,
      copyCount: 1
    }
  };
}

interface CreatedResultSource {
  accountId: string;
  newObjectId: string;
  sourceName: string;
}

function collectCreatedResults(results: TaskResult[]): CreatedResultSource[] {
  const seenAccountIds = new Set<string>();
  const createdResults: CreatedResultSource[] = [];

  for (const result of results) {
    const accountId = result.accountId.trim();
    const newObjectId = result.newObjectId.trim();
    if (!accountId || !newObjectId || seenAccountIds.has(accountId)) {
      continue;
    }

    seenAccountIds.add(accountId);
    createdResults.push({
      accountId,
      newObjectId,
      sourceName: result.sourceName.trim()
    });
  }

  return createdResults;
}

function countCreatedResults(results: TaskResult[]): number {
  return results.filter((result) => result.accountId.trim() && result.newObjectId.trim()).length;
}

function formatCreatedResultsCopyLabel(accountCount: number, firstObjectId: string): string {
  if (accountCount === 0) {
    return '暂无创建结果可带入';
  }

  if (accountCount === 1) {
    return `可带入：${firstObjectId}`;
  }

  return `可带入：${accountCount} 个账户的新广告系列`;
}
