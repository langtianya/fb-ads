import { describe, it, expect, vi } from 'vitest';
import { scenario } from '../../../../../../tests/createAdFixtures.js';

describe('direct API creation', () => {
  it.each(['single', 'carousel', 'flexible'] as const)('creates %s without reading any source object', async format => {
    const s = scenario();
    s.config.createAdApi.format = format;
    if (format !== 'single') s.config.createAdApi.materials.push({ kind: 'video', id: 'video-1' });
    const result = await s.service.execute(s.task(), s.config);
    expect(s.reads).toEqual(['act_target', 'act_target/adimages', 'act_target/advideos', format === 'flexible' ? 'created-3' : 'created-4', 'act_target']);
    expect(s.requests.map(item => item.url)).toEqual(format === 'flexible'
      ? ['act_target/campaigns', 'act_target/adsets', 'act_target/ads']
      : ['act_target/campaigns', 'act_target/adsets', 'act_target/adcreatives', 'act_target/ads']);
    expect(result.id).toBe('created-1');
    const adset = s.requests.find(item => item.url.endsWith('/adsets'))!;
    expect(adset.payload).toMatchObject({ campaign_id: 'created-1',
      optimization_goal: 'PROFILE_AND_PAGE_ENGAGEMENT', destination_type: 'FACEBOOK_PAGE', promoted_object: { page_id: 'page' } });
    expect(result.creativeKind).toBe(format === 'single' ? 'image' : format === 'carousel' ? 'mixed-carousel' : 'flexible-mixed');
    expect(JSON.stringify(s.requests)).not.toContain('source');
  });
  it('does not repeat writes when a partial creation fails', async () => {
    const s = scenario();
    vi.mocked(s.operations.request).mockImplementationOnce(async () => ({ id: 'campaign-created' }))
      .mockRejectedValueOnce(new Error('network interrupted'));
    await expect(s.service.execute(s.task(), s.config)).rejects.toThrow('campaign:campaign-created');
    expect(s.operations.request).toHaveBeenCalledTimes(2);
  });
  it('keeps successful objects when enhancement readback fails', async () => {
    const s = scenario();
    const original = s.operations.get;
    vi.mocked(s.operations.get).mockImplementationOnce(async () => ({ id: 'act_target', currency: s.config.currency, timezone_name: s.config.timezone, account_status: 1 }))
      .mockRejectedValueOnce(new Error('readback unavailable'));
    const result = await s.service.execute(s.task(), s.config);
    expect(result.createdObjects).toHaveLength(4);
    expect(result.enhancementVerification?.error).toBe('readback unavailable');
    expect(s.requests).toHaveLength(4);
  });
  it('fails before any write for an unavailable target material', async () => {
    const s = scenario();
    s.config.createAdApi.materials = [{ kind: 'image', id: 'missing' }];
    await expect(s.service.execute(s.task(), s.config)).rejects.toThrow('素材不可用');
    expect(s.requests).toEqual([]);
  });
  it('searches interests through the gateway, deduplicating numeric IDs', async () => {
    const s = scenario();
    vi.mocked(s.operations.request).mockResolvedValueOnce({ data: [
      { id: '123', name: 'Running' }, { id: '123', name: 'Running' }, { id: 'bad', name: 'Bad' }, { id: '456', name: '' }
    ] } as never);
    expect(await s.service.searchInterests(' Running ', s.config)).toEqual([
      { id: '123', name: 'Running', category: 'interest', type: 'interests', uniqueId: 'interests.123' }
    ]);
    await expect(s.service.searchInterests(' ', s.config)).rejects.toThrow('请输入');
    expect(s.operations.request).toHaveBeenCalledTimes(1);
  });
  it('uses the same gateway for asset queries', async () => {
    const s = scenario();
    expect((await s.service.listMaterials('act_target', s.config)).length).toBe(3);
    expect(await s.service.listPixels('act_target', s.config)).toEqual([{ id: '333', name: 'Pixel' }]);
    expect((await s.service.readAccount('act_target', s.config)).id).toBe('act_target');
  });
});
