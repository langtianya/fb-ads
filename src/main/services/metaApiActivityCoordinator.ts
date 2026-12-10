export type MetaApiActivity = 'query' | 'debug' | 'asset-summary' | 'execution';

export class MetaApiActivityCoordinator {
  private readonly counts = new Map<MetaApiActivity, number>();

  get current(): MetaApiActivity | null {
    for (const activity of ['execution', 'asset-summary', 'debug', 'query'] as const) {
      if ((this.counts.get(activity) ?? 0) > 0) return activity;
    }
    return null;
  }

  begin(activity: MetaApiActivity): void {
    const executionCount = this.counts.get('execution') ?? 0;
    const total = [...this.counts.values()].reduce((sum, count) => sum + count, 0);
    if (executionCount > 0 && activity !== 'execution') {
      throw new Error(buildMetaApiActivityConflictMessage('execution', activity));
    }
    if (activity === 'execution' && executionCount === 0 && total > 0) {
      throw new Error(buildMetaApiActivityConflictMessage(this.current!, activity));
    }
    if (activity === 'asset-summary' && (this.counts.get(activity) ?? 0) > 0) {
      throw new Error(buildMetaApiActivityConflictMessage('asset-summary', activity));
    }
    this.counts.set(activity, (this.counts.get(activity) ?? 0) + 1);
  }

  end(activity: MetaApiActivity): void {
    const next = Math.max(0, (this.counts.get(activity) ?? 0) - 1);
    if (next === 0) this.counts.delete(activity);
    else this.counts.set(activity, next);
  }

  async run<T>(activity: MetaApiActivity, action: () => Promise<T>): Promise<T> {
    this.begin(activity);
    try {
      return await action();
    } finally {
      this.end(activity);
    }
  }
}

export function buildMetaApiActivityConflictMessage(
  active: MetaApiActivity,
  requested: MetaApiActivity
): string {
  if (active === 'execution') {
    return requested === 'asset-summary'
      ? 'Meta API 任务正在执行，请等待完成后再加载账户资产概览'
      : 'Meta API 任务正在执行，请等待完成后重试';
  }
  if (requested === 'execution') {
    return active === 'asset-summary'
      ? '账户资产概览正在加载，请等待完成后再执行 Meta API 任务'
      : '已有 Meta API 请求正在处理，请等待完成后再执行任务';
  }
  return active === 'asset-summary'
    ? '账户资产概览正在加载，请等待完成'
    : '已有 Meta API 请求正在处理，请等待完成后重试';
}
