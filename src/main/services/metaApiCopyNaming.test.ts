import { describe, expect, it } from 'vitest';
import type { PlannedTask } from '../../shared/types.js';
import {
  readMetaAdCopyName,
  readMetaAdSetCopyName,
  readMetaTopLevelCopyName
} from './metaApi/copy/standard/metaCopyNaming.js';
import { readOptionalMetaObjectName } from './metaApi/metaObjectNaming.js';

describe('Meta API copy naming', () => {
  it('shares optional name normalization with future API creation modules', () => {
    expect(readOptionalMetaObjectName('  新广告  ')).toBe('新广告');
    expect(readOptionalMetaObjectName('   ')).toBeUndefined();
    expect(readOptionalMetaObjectName(undefined)).toBeUndefined();
  });
  it('selects and trims the top-level name for each copy level', () => {
    expect(readMetaTopLevelCopyName(buildTask({
      sourceType: 'campaign',
      campaignName: '  新广告系列  ',
      adsetName: '新广告组'
    }))).toBe('新广告系列');
    expect(readMetaTopLevelCopyName(buildTask({
      sourceType: 'adset',
      campaignName: '新广告系列',
      adsetName: '  新广告组  '
    }))).toBe('新广告组');
  });

  it('omits an empty top-level name so Meta can retain its generated name', () => {
    expect(readMetaTopLevelCopyName(buildTask({ campaignName: '   ' }))).toBeUndefined();
  });

  it('uses the configured ad set and ad names for every layered object', () => {
    const task = buildTask({ adsetName: '  统一广告组  ', adName: '  统一广告  ' });

    expect(readMetaAdSetCopyName(task, '源广告组 1')).toBe('统一广告组');
    expect(readMetaAdSetCopyName(task, '源广告组 2')).toBe('统一广告组');
    expect(readMetaAdCopyName(task, '源广告 1')).toBe('统一广告');
    expect(readMetaAdCopyName(task, '源广告 2')).toBe('统一广告');
  });

  it('keeps the existing automatic layered names when configured names are empty', () => {
    const task = buildTask({ adsetName: '', adName: '   ' });

    expect(readMetaAdSetCopyName(task, ' 源广告组 ')).toBe('源广告组 - copy');
    expect(readMetaAdCopyName(task, undefined)).toBe('复制广告 - copy');
  });
});

function buildTask(overrides: Partial<PlannedTask> = {}): PlannedTask {
  return {
    sourceType: 'campaign',
    campaignName: '',
    adsetName: '',
    adName: '',
    ...overrides
  } as PlannedTask;
}
