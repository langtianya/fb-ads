export type MetaRuleScheduleType = 'SEMI_HOURLY' | 'DAILY' | 'HOURLY' | 'CUSTOM';

export interface MetaRuleScheduleSpec {
  schedule_type: MetaRuleScheduleType;
}

export function normalizeRuleScheduleType(schedule: string): MetaRuleScheduleType {
  const normalized = schedule.trim().toUpperCase();

  if (normalized === 'DAILY') {
    return 'DAILY';
  }

  if (normalized === 'HOURLY') {
    return 'HOURLY';
  }

  if (normalized === 'CUSTOM') {
    return 'CUSTOM';
  }

  return 'SEMI_HOURLY';
}

export function buildRuleScheduleSpec(schedule: string): MetaRuleScheduleSpec | undefined {
  if (!schedule.trim()) {
    return undefined;
  }

  return {
    schedule_type: normalizeRuleScheduleType(schedule)
  };
}
