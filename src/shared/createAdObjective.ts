import type { CreateAdObjective } from './types.js';

export function formatCreateAdObjectiveLabel(objective: CreateAdObjective): string {
  if (objective === 'engagement') {
    return '互动';
  }
  return '销量';
}

export function formatCreateAdObjectiveSearchText(objective: CreateAdObjective): RegExp {
  return objective === 'engagement' ? /^(互动|Engagement)$/i : /^(销量|Sales)$/i;
}
