import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { imageSize } from 'image-size';
import { scenario } from '../../../../../../tests/createAdFixtures.js';
import { validateCreateAdImage } from './imageValidation.js';

vi.mock('node:fs/promises', () => ({ readFile: vi.fn() }));
vi.mock('image-size', () => ({ imageSize: vi.fn() }));
afterEach(() => vi.resetAllMocks());

describe('image checks before upload', () => {
  it.each([[720, 1280], [1080, 1080], [600, 750], [1200, 750]])('uploads a supported %i × %i image', async (width, height) => {
    const s = scenario();
    vi.mocked(s.operations.listAll).mockResolvedValue([]);
    vi.mocked(readFile).mockResolvedValue(Buffer.from('image'));
    vi.mocked(imageSize).mockReturnValue({ width, height, type: 'png' });
    vi.mocked(s.operations.request).mockResolvedValue({ images: { image: { hash: 'uploaded' } } });
    await expect(s.service.uploadMaterial('act_target', 'image.png', s.config)).resolves.toMatchObject({ id: 'uploaded', width, height });
    expect(s.operations.request).toHaveBeenCalledTimes(1);
  });
  it.each([
    [599, 1280, 'single'], [720, 749, 'single'], [1200, 628, 'single'], [600, 2000, 'single'],
    [720, 1280, 'carousel'], [1080, 1350, 'carousel'], [NaN, 1280, 'single']
  ] as const)('rejects %i × %i for %s without uploading', async (width, height, format) => {
    const s = scenario(); s.config.createAdApi.format = format;
    vi.mocked(readFile).mockResolvedValue(Buffer.from('image'));
    vi.mocked(imageSize).mockReturnValue({ width, height, type: 'png' });
    await expect(s.service.uploadMaterial('act_target', 'image.png', s.config)).rejects.toThrow();
    expect(s.operations.request).not.toHaveBeenCalled();
  });
  it('rejects disguised unsupported content before uploading', async () => {
    const s = scenario();
    vi.mocked(readFile).mockResolvedValue(Buffer.from('image'));
    vi.mocked(imageSize).mockReturnValue({ width: 1080, height: 1080, type: 'gif' });
    await expect(s.service.uploadMaterial('act_target', 'image.png', s.config)).rejects.toThrow('有效的 JPG 或 PNG');
    expect(s.operations.request).not.toHaveBeenCalled();
  });
  it('rejects oversized files before decoding or uploading', async () => {
    const s = scenario();
    vi.mocked(readFile).mockResolvedValue(Buffer.alloc(30 * 1024 * 1024 + 1));
    await expect(s.service.uploadMaterial('act_target', 'image.png', s.config)).rejects.toThrow('30 MB');
    expect(imageSize).not.toHaveBeenCalled();
    expect(s.operations.request).not.toHaveBeenCalled();
  });
  it('accepts a square carousel and rejects a video-only placement', () => {
    const { config } = scenario();
    expect(() => validateCreateAdImage(1080, 1080, 'carousel', config)).not.toThrow();
    config.createAdPlacementMode = 'manual';
    config.createAdPlacementControls = [{ id: 'audience_network/rewarded_video', label: 'Rewarded video', group: '', checked: true }];
    expect(() => validateCreateAdImage(720, 1280, 'single', config)).toThrow('激励视频');
    config.createAdPlacementControls[0]!.checked = false;
    expect(() => validateCreateAdImage(720, 1280, 'single', config)).toThrow('先选择手动版位');
  });
});
