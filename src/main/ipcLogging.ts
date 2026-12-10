import type { ExecutionLogEntry } from '../shared/types.js';
import { redactSensitive } from './services/fileLogger.js';
import type { FileLogger } from './services/fileLogger.js';

type UserActionDetails = Record<string, unknown>;

export function persistExecutionLog(logger: FileLogger, log: ExecutionLogEntry): void {
  const details: Record<string, unknown> = {
    executionLogId: log.id,
    timestamp: log.timestamp
  };
  if (log.waitUntil !== undefined) {
    details.waitUntil = log.waitUntil;
  }
  if (log.waitMs !== undefined) {
    details.waitMs = log.waitMs;
  }
  if (log.details !== undefined) {
    Object.assign(details, log.details);
  }

  const level = log.level === 'success' ? 'info' : log.level;
  logger[level](log.message, details);
}

export function logUserAction(logger: FileLogger, action: string, details: UserActionDetails = {}): void {
  const userAction = action.trim() || '未知操作';
  logger.info(`用户操作：${userAction}`, {
    ...normalizeUserActionDetails(redactSensitive(details)),
    userAction
  });
}

export function withIpcErrorLogging<TArgs extends unknown[], TResult>(
  logger: FileLogger,
  channel: string,
  handler: (...args: TArgs) => TResult | PromiseLike<TResult>
): (...args: TArgs) => Promise<TResult> {
  return (...args: TArgs) => {
    try {
      return Promise.resolve(handler(...args))
        .catch((error: unknown) => {
          logger.error(error, { ipcChannel: channel });
          throw error;
        });
    } catch (error) {
      logger.error(error, { ipcChannel: channel });
      return Promise.reject(error);
    }
  };
}

function normalizeUserActionDetails(details: unknown): UserActionDetails {
  if (!details || typeof details !== 'object' || Array.isArray(details)) {
    return {};
  }

  return details as UserActionDetails;
}
