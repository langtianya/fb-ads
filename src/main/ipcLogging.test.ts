import { describe, expect, it } from 'vitest';
import type { ExecutionLogEntry } from '../shared/types.js';
import type { FileLogger } from './services/fileLogger.js';
import { logUserAction, persistExecutionLog, withIpcErrorLogging } from './ipcLogging.js';

describe('IPC file logging', () => {
  it('persists execution logs through the matching file-log level', () => {
    const calls: Array<{ level: string; message: unknown; details: unknown }> = [];
    const logger = createRecordingLogger(calls);
    const log: ExecutionLogEntry = {
      id: 'execution-1',
      timestamp: '2026-06-11T05:00:00.000Z',
      level: 'warning',
      message: 'Meta 限流等待',
      waitUntil: '2026-06-11T05:01:00.000Z',
      waitMs: 60_000
    };

    persistExecutionLog(logger, log);

    expect(calls).toEqual([{
      level: 'warning',
      message: 'Meta 限流等待',
      details: {
        executionLogId: 'execution-1',
        timestamp: '2026-06-11T05:00:00.000Z',
        waitUntil: '2026-06-11T05:01:00.000Z',
        waitMs: 60_000
      }
    }]);
  });

  it('persists internal execution-log details for troubleshooting', () => {
    const calls: Array<{ level: string; message: unknown; details: unknown }> = [];
    const logger = createRecordingLogger(calls);
    const log: ExecutionLogEntry = {
      id: 'meta-api-usage-1',
      timestamp: '2026-06-11T09:00:00.000Z',
      level: 'warning',
      message: 'Meta 限流状态：广告账户使用率约 92%，接近上限',
      details: {
        metaUsage: {
          method: 'POST',
          path: '/v21.0/new_adset',
          status: 200,
          snapshot: {
            maxPercentage: 92,
            retryAfterSeconds: 0,
            adAccount: {
              accountUtilization: 92
            },
            businessUseCases: []
          }
        }
      }
    };

    persistExecutionLog(logger, log);

    expect(calls).toEqual([{
      level: 'warning',
      message: 'Meta 限流状态：广告账户使用率约 92%，接近上限',
      details: {
        executionLogId: 'meta-api-usage-1',
        timestamp: '2026-06-11T09:00:00.000Z',
        metaUsage: {
          method: 'POST',
          path: '/v21.0/new_adset',
          status: 200,
          snapshot: {
            maxPercentage: 92,
            retryAfterSeconds: 0,
            adAccount: {
              accountUtilization: 92
            },
            businessUseCases: []
          }
        }
      }
    }]);
  });

  it('records user actions with sensitive fields redacted before they reach the logger', () => {
    const calls: Array<{ level: string; message: unknown; details: unknown }> = [];
    const logger = createRecordingLogger(calls);

    logUserAction(logger, '选择授权方式', {
      authorizationMode: 'facebook-server',
      accessToken: 'EAAB-secret-token',
      nested: {
        appSecret: 'app-secret'
      }
    });

    expect(calls).toEqual([{
      level: 'info',
      message: '用户操作：选择授权方式',
      details: {
        authorizationMode: 'facebook-server',
        accessToken: '[REDACTED]',
        nested: {
          appSecret: '[REDACTED]'
        },
        userAction: '选择授权方式'
      }
    }]);
  });

  it('logs the IPC channel and rethrows the original failure', async () => {
    const calls: Array<{ level: string; message: unknown; details: unknown }> = [];
    const logger = createRecordingLogger(calls);
    const failure = new Error('request failed');
    const handler = withIpcErrorLogging(logger, 'automation:test-proxy', async () => {
      throw failure;
    });

    await expect(handler()).rejects.toBe(failure);
    expect(calls).toEqual([{
      level: 'error',
      message: failure,
      details: { ipcChannel: 'automation:test-proxy' }
    }]);
  });

  it('logs synchronous IPC failures before returning a rejected promise', async () => {
    const calls: Array<{ level: string; message: unknown; details: unknown }> = [];
    const logger = createRecordingLogger(calls);
    const failure = new Error('sync request failed');
    const handler = withIpcErrorLogging(logger, 'automation:create-preview', () => {
      throw failure;
    });

    await expect(handler()).rejects.toBe(failure);
    expect(calls).toEqual([{
      level: 'error',
      message: failure,
      details: { ipcChannel: 'automation:create-preview' }
    }]);
  });
});

function createRecordingLogger(
  calls: Array<{ level: string; message: unknown; details: unknown }>
): FileLogger {
  return {
    info: (message, details) => calls.push({ level: 'info', message, details }),
    warning: (message, details) => calls.push({ level: 'warning', message, details }),
    error: (message, details) => calls.push({ level: 'error', message, details })
  };
}
