export interface RetryProgressLogOptions {
  attempt: number;
  maxAttempts: number;
  waitMs?: number;
}

export type RetryExhaustedMessageOptions = Omit<RetryProgressLogOptions, 'attempt'>;

export function formatRetryProgressLog(
  message: string,
  options: RetryProgressLogOptions
): string {
  const waitDescription = options.waitMs === undefined
    ? ''
    : `，每次 ${formatRetryWaitDuration(options.waitMs)}`;
  return `${message}，第 ${options.attempt} 次重试（共 ${options.maxAttempts} 次${waitDescription}）`;
}

export function formatRetryExhaustedMessage(
  message: string,
  options: RetryExhaustedMessageOptions
): string {
  const waitDescription = options.waitMs === undefined
    ? ''
    : `，每次 ${formatRetryWaitDuration(options.waitMs)}`;
  return `${message}（已重试 ${options.maxAttempts} 次${waitDescription}）`;
}

function formatRetryWaitDuration(waitMs: number): string {
  if (waitMs < 1_000) {
    return `${waitMs} 毫秒`;
  }

  return `${waitMs / 1_000} 秒`;
}
