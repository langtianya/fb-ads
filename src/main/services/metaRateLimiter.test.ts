import { describe, expect, it } from 'vitest';
import { createMetaRateLimiter } from './metaRateLimiter.js';

describe('createMetaRateLimiter', () => {
  it('uses a small default spacing instead of fixed development-tier score pacing', async () => {
    let now = 0;
    const waits: number[] = [];
    const limiter = createMetaRateLimiter({
      now: () => now,
      wait: async (ms) => {
        waits.push(ms);
        now += ms;
      }
    });

    await limiter.waitForSlot('POST');
    await limiter.waitForSlot('POST');
    await limiter.waitForSlot('GET');

    expect(waits).toEqual([1_000, 1_000]);
  });

  it('can still apply score pacing when explicitly configured', async () => {
    let now = 0;
    const waits: number[] = [];
    const limiter = createMetaRateLimiter({
      scoreLimit: 60,
      windowMs: 5 * 60 * 1000,
      minimumIntervalMs: 0,
      now: () => now,
      wait: async (ms) => {
        waits.push(ms);
        now += ms;
      }
    });

    await limiter.waitForSlot('POST');
    await limiter.waitForSlot('POST');
    await limiter.waitForSlot('GET');

    expect(waits).toEqual([15_000, 15_000]);
  });

  it('honors Meta regain-access usage headers before the next request', async () => {
    let now = 0;
    const waits: number[] = [];
    const limiter = createMetaRateLimiter({
      minimumIntervalMs: 0,
      now: () => now,
      wait: async (ms) => {
        waits.push(ms);
        now += ms;
      }
    });

    await limiter.waitForSlot('GET');
    limiter.observeResponse(
      new Headers({
        'x-business-use-case-usage': JSON.stringify({
          '795152830023077': [
            {
              type: 'ads_management',
              call_count: 100,
              total_time: 100,
              total_cputime: 100,
              estimated_time_to_regain_access: 2
            }
          ]
        })
      }),
      'act_795152830023077'
    );
    await limiter.waitForSlot('GET');

    expect(waits).toEqual([120_000]);
  });

  it('slows down when Meta usage headers approach the ceiling', async () => {
    let now = 0;
    const waits: number[] = [];
    const limiter = createMetaRateLimiter({
      minimumIntervalMs: 0,
      usageSlowdownThreshold: 80,
      usagePauseThreshold: 100,
      usageSlowdownMs: 10_000,
      usagePauseMs: 60_000,
      now: () => now,
      wait: async (ms) => {
        waits.push(ms);
        now += ms;
      }
    });

    await limiter.waitForSlot('GET');
    limiter.observeResponse(
      new Headers({
        'x-business-use-case-usage': JSON.stringify({
          '795152830023077': [
            {
              type: 'ads_management',
              call_count: 90,
              total_time: 35,
              total_cputime: 42,
              estimated_time_to_regain_access: 0
            }
          ]
        })
      }),
      'act_795152830023077'
    );
    await limiter.waitForSlot('POST');

    expect(waits).toEqual([35_000]);
  });

  it('notifies the caller before an internal rate-limit wait starts', async () => {
    let now = 0;
    const waits: number[] = [];
    const notifications: Array<{ waitMs: number; waitUntil: string; method: string }> = [];
    const limiter = createMetaRateLimiter({
      now: () => now,
      onWait: (event) => {
        notifications.push(event);
      },
      wait: async (ms) => {
        waits.push(ms);
        now += ms;
      }
    });

    await limiter.waitForSlot('POST');
    await limiter.waitForSlot('POST');

    expect(waits).toEqual([1_000]);
    expect(notifications).toEqual([
      {
        method: 'POST',
        waitMs: 1_000,
        waitUntil: new Date(1_000).toISOString()
      }
    ]);
  });
});
