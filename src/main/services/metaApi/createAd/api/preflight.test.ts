import { describe, it, expect, vi } from 'vitest';
import { scenario } from '../../../../../../tests/createAdFixtures.js';
import { preflightCreateAdApi, readCreateAdAccount } from './preflight.js';

describe('direct creation preflight', () => {
  it.each(['campaignName', 'adsetName', 'adName'] as const)('blocks blank %s before any API call', async field => {
    const s = scenario();
    const task = s.task();
    const listPages = s.operations.listPages;
    task[field] = ' \t ';
    await expect(s.service.execute(task, s.config)).rejects.toThrow('请填写广告系列、广告组和广告名称');
    expect(s.requests).toEqual([]);
    expect(s.operations.get).not.toHaveBeenCalled();
    expect(listPages).not.toHaveBeenCalled();
  });
  it.each([{ width: 599, height: 1280 }, { width: undefined, height: undefined }])('blocks unusable or unknown dimensions before writes', async dimensions => {
    const s = scenario();
    vi.mocked(s.operations.listAll).mockImplementation(async path => path.endsWith('/adimages')
      ? [{ hash: 'image-1', name: 'one', ...dimensions }] as never : []);
    await expect(s.service.execute(s.task(), s.config)).rejects.toThrow('素材 one');
    expect(s.requests).toEqual([]);
  });
  it('rechecks dimensions when the format changes after upload', async () => {
    const s = scenario();
    s.config.createAdApi.format = 'carousel';
    s.config.createAdApi.materials.push({ id: 'image-2', kind: 'image' });
    vi.mocked(s.operations.listAll).mockImplementation(async path => path.endsWith('/adimages')
      ? ['image-1', 'image-2'].map(hash => ({ hash, width: 720, height: 1280 })) as never : []);
    await expect(s.service.execute(s.task(), s.config)).rejects.toThrow('1080px');
    expect(s.requests).toEqual([]);
  });
  it('accepts a complete form without source identifiers', async () => {
    const s = scenario();
    expect(await preflightCreateAdApi(s.operations, s.task(), s.config)).toMatchObject({ kind: 'image', materials: [{ id: 'image-1' }] });
  });
  it('resolves the target video cover from the target account', async () => {
    const s = scenario();
    s.config.createAdApi.materials = [{ id: 'video-1', kind: 'video' }];
    expect(await preflightCreateAdApi(s.operations, s.task(), s.config)).toMatchObject({
      kind: 'video', materials: [{ pictureUrl: 'https://target.example/cover.jpg' }]
    });
  });
  it('does not require a Pixel for on-ad engagement', async () => {
    const s = scenario();
    s.config.createAdObjective = 'engagement';
    s.config.createAdConversionLocation = 'instagram-or-facebook';
    s.config.createAdApi.targetPixelId = '';
    await preflightCreateAdApi(s.operations, s.task(), s.config);
    expect(s.operations.listCreateAdPixels).not.toHaveBeenCalled();
  });
  it.each([
    [{ id: 'wrong', account_status: 1 }, '预检失败'],
    [{ id: 'act_target', account_status: 2 }, '不可投放'],
    [{ id: 'act_target', account_status: 1 }, '币种或时区'],
    [{ id: 'act_target', account_status: 1, currency: 'EUR', timezone_name: 'Europe/Paris' }, '已变化']
  ])('rejects an invalid target account: %j', async (account, message) => {
    const s = scenario(); vi.mocked(s.operations.get).mockResolvedValueOnce(account);
    await expect(preflightCreateAdApi(s.operations, s.task(), s.config)).rejects.toThrow(message);
    expect(s.requests).toEqual([]);
  });
  it.each(['page', 'pixel', 'expired', 'account', 'task', 'input'] as const)('rejects %s before writes', async reason => {
    const s = scenario(); const task = s.task();
    if (reason === 'page') vi.mocked(s.operations.listPages).mockResolvedValue([]);
    if (reason === 'pixel') {
      task.createAdObjective = 'sales'; task.createAdConversionLocation = 'website';
      s.config.createAdObjective = 'sales'; s.config.createAdConversionLocation = 'website';
      vi.mocked(s.operations.listCreateAdPixels).mockResolvedValue([]);
    }
    if (reason === 'expired') task.scheduledStartTime = '2000-01-01T00:00:00Z';
    if (reason === 'account') task.accountId = 'act_other';
    if (reason === 'task') task.operationMode = 'copy';
    if (reason === 'input') {
      task.createAdSalesWebsiteUrl = '';
      await expect(preflightCreateAdApi(s.operations, task, s.config)).resolves.toBeTruthy();
      return;
    }
    await expect(preflightCreateAdApi(s.operations, task, s.config)).rejects.toThrow();
    expect(s.requests).toEqual([]);
  });
  it('rejects an empty account before making a request', async () => {
    const s = scenario();
    await expect(readCreateAdAccount(s.operations, '', s.config)).rejects.toThrow('请选择');
    expect(s.operations.get).not.toHaveBeenCalled();
  });
});
