import type { PlannedTask } from '../../../../../shared/types.js';
import {
  buildAutomaticMetaCopyName,
  readOptionalMetaObjectName
} from '../../metaObjectNaming.js';

export function readMetaTopLevelCopyName(task: PlannedTask): string | undefined {
  return readOptionalMetaObjectName(
    task.sourceType === 'campaign' ? task.campaignName : task.adsetName
  );
}

export function readMetaAdSetCopyName(task: PlannedTask, sourceName?: string): string {
  return readOptionalMetaObjectName(task.adsetName)
    ?? buildAutomaticMetaCopyName(sourceName, '复制广告组');
}

export function readMetaAdCopyName(task: PlannedTask, sourceName?: string): string {
  return readOptionalMetaObjectName(task.adName)
    ?? buildAutomaticMetaCopyName(sourceName, '复制广告');
}
