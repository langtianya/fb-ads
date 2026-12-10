import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { scenario } from '../../../../../../tests/createAdFixtures.js';
import { CreateAdApiService } from './createAdApiService.js';
import { PNG } from 'pngjs';

vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }));
const png = (value: number, compression = 9) => PNG.sync.write({ width: 720, height: 1280, data: Buffer.alloc(720 * 1280 * 4, value) } as PNG, { deflateLevel: compression });
const candidate = { hash: 'existing', name: 'same.png', width: 720, height: 1280, url: 'https://scontent.fbcdn.net/image', status: 'ACTIVE' };
afterEach(() => vi.resetAllMocks());
function setup() {
  const s = scenario();
  vi.mocked(readFile).mockResolvedValue(png(255));
  vi.mocked(s.operations.listAll).mockResolvedValue([candidate]);
  vi.mocked(s.operations.request).mockResolvedValue({ images: { image: { hash: 'new' } } });
  const download = vi.fn(async () => png(255, 0));
  return { ...s, download, service: new CreateAdApiService(s.operations, s.operations, download) };
}
describe('account image content reuse without local records', () => {
  it('reuses identical pixels despite different encoding, after restarting the service', async () => {
    const s = setup();
    for (const filename of ['same.png', 'same.png']) {
      const service = new CreateAdApiService(s.operations, s.operations, s.download);
      await expect(service.uploadMaterial('act_1', filename, s.config)).resolves.toMatchObject({ id: 'existing', uploadOutcome: 'matched' });
    }
    expect(s.operations.request).not.toHaveBeenCalled();
    expect(s.operations.listAll).toHaveBeenCalledTimes(2);
  });
  it('checks each account independently and uploads only when no identical bytes exist', async () => {
    const s = setup();
    await s.service.uploadMaterial('act_1', 'same.png', s.config);
    s.download.mockResolvedValue(png(128));
    await expect(s.service.uploadMaterial('act_2', 'same.png', s.config)).resolves.toMatchObject({ id: 'new', uploadOutcome: 'uploaded' });
    expect(s.operations.request).toHaveBeenCalledTimes(1);
    expect(s.operations.listAll).toHaveBeenLastCalledWith('act_2/adimages', 'hash,name,width,height,url,status', s.config, expect.anything());
  });
  it.each(['query', 'download', 'missing-url'])('does not upload after an incomplete %s check', async reason => {
    const s = setup();
    if (reason === 'query') vi.mocked(s.operations.listAll).mockRejectedValue(new Error('query failed'));
    if (reason === 'download') s.download.mockRejectedValue(new Error('download failed'));
    if (reason === 'missing-url') vi.mocked(s.operations.listAll).mockResolvedValue([{ ...candidate, url: undefined }]);
    await expect(s.service.uploadMaterial('act_1', 'same.png', s.config)).rejects.toThrow();
    expect(s.operations.request).not.toHaveBeenCalled();
  });
  it.each([{ name: 'untitled' }, { name: 'renamed.png' }, { width: 1080 }, { height: 720 }])('does not download candidates with different metadata: %j', async patch => {
    const s = setup();
    vi.mocked(s.operations.listAll).mockResolvedValue([{ ...candidate, ...patch }]);
    await expect(s.service.uploadMaterial('act_1', 'same.png', s.config)).resolves.toMatchObject({ id: 'new' });
    expect(s.download).not.toHaveBeenCalled();
  });
  it('checks multiple matching candidates serially and stops at an exact match', async () => {
    const s = setup();
    vi.mocked(s.operations.listAll).mockResolvedValue([candidate, { ...candidate, hash: 'match' }, { ...candidate, hash: 'later' }]);
    s.download.mockResolvedValueOnce(png(128));
    await expect(s.service.uploadMaterial('act_1', 'same.png', s.config)).resolves.toMatchObject({ id: 'match' });
    expect(s.download).toHaveBeenCalledTimes(2);
    expect(s.operations.request).not.toHaveBeenCalled();
  });
  it('ignores deleted images and uploads to an empty account', async () => {
    const s = setup();
    vi.mocked(s.operations.listAll).mockResolvedValue([{ hash: 'deleted', status: 'DELETED' }]);
    await expect(s.service.uploadMaterial('act_1', 'image.png', s.config)).resolves.toMatchObject({ id: 'new' });
    expect(s.download).not.toHaveBeenCalled();
  });
});
