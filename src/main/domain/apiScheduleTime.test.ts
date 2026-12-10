import { describe, expect, it } from 'vitest';
import { apiScheduleTime } from './apiScheduleTime.js';

describe('API schedule timezone', () => {
  it.each([
    ['2026-10-31T01:36', 'PST8PDT', '2026-10-31T08:36:00.000Z'],
    ['2026-11-30T01:36', 'America/Los_Angeles', '2026-11-30T09:36:00.000Z'],
    ['2026-11-30T01:36', 'Asia/Shanghai', '2026-11-29T17:36:00.000Z'],
    ['2026-11-30T01:36', 'UTC', '2026-11-30T01:36:00.000Z']
  ])('converts %s in %s', (value, zone, expected) => {
    expect(apiScheduleTime(value, zone)).toBe(expected);
  });
  it.each([
    ['2026-03-08T02:30', 'America/Los_Angeles'],
    ['2026-11-01T01:30', 'America/Los_Angeles'],
    ['2026-02-30T01:00', 'UTC'],
    ['2026-11-30T01:36', 'invalid'],
    ['2026-11-30T01:36', '']
  ])('rejects invalid or ambiguous schedule %s %s', (value, zone) => {
    expect(() => apiScheduleTime(value, zone)).toThrow();
  });
});
