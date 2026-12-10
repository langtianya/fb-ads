import { describe, expect, it } from 'vitest';
import { formatRetryExhaustedMessage, formatRetryProgressLog } from './retryLogs.js';

describe('formatRetryProgressLog', () => {
  it('formats retry progress with a fixed wait duration', () => {
    expect(formatRetryProgressLog('预算层级尚未加载完整', {
      attempt: 3,
      maxAttempts: 3,
      waitMs: 4_000
    })).toBe('预算层级尚未加载完整，第 3 次重试（共 3 次，每次 4 秒）');
  });

  it('supports retry progress without a fixed wait duration', () => {
    expect(formatRetryProgressLog('操作未通过校验', {
      attempt: 1,
      maxAttempts: 2
    })).toBe('操作未通过校验，第 1 次重试（共 2 次）');
  });

  it('uses milliseconds for waits shorter than one second', () => {
    expect(formatRetryProgressLog('控件未稳定出现', {
      attempt: 1,
      maxAttempts: 3,
      waitMs: 500
    })).toBe('控件未稳定出现，第 1 次重试（共 3 次，每次 500 毫秒）');
  });

  it('formats an exhausted retry summary with the same count and wait style', () => {
    expect(formatRetryExhaustedMessage('控件仍未出现', {
      maxAttempts: 3,
      waitMs: 4_000
    })).toBe('控件仍未出现（已重试 3 次，每次 4 秒）');
  });
});
