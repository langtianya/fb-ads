import type { AutomationConfig, CreateAdApiConfig, PlannedTask } from '../../../../../shared/types.js';
import { MetaApiError } from '../../metaApiErrors.js';

type PlacementConfig = Pick<AutomationConfig | PlannedTask, 'createAdPlacementMode' | 'createAdPlacementControls'>;

/** Conservative application policy, not a claim about universal Meta API minima.
 * Keep upload and execution checks identical. Official placement minima still need verification.
 */
export function validateCreateAdImage(
  width: number,
  height: number,
  format: CreateAdApiConfig['format'],
  placements: PlacementConfig
): void {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    throw new MetaApiError('无法确认图片尺寸，请重新选择有效图片');
  }
  const minimumWidth = format === 'carousel' ? 1080 : 600;
  const minimumHeight = format === 'carousel' ? 1080 : 750;
  if (width < minimumWidth || height < minimumHeight) {
    throw new MetaApiError(`图片为 ${width}×${height}px；本软件${format === 'carousel' ? '轮播图片要求宽、高均至少 1080px' : '图片要求宽至少 600px、高至少 750px'}，已阻止使用`);
  }
  if (format === 'carousel' && width !== height) {
    throw new MetaApiError(`轮播图片为 ${width}×${height}px；本软件要求轮播使用 1:1 方图，请先裁剪后上传`);
  }
  // Allow one pixel of rounding at the ratio boundaries (e.g. 1200 × 628).
  if (format !== 'carousel' && (width < Math.floor(height * 9 / 16) || width > Math.ceil(height * 1.91))) {
    throw new MetaApiError(`图片为 ${width}×${height}px；本软件支持 9:16 至 1.91:1 的图片，请先裁剪后上传`);
  }
  if (placements.createAdPlacementMode === 'manual') {
    const selected = placements.createAdPlacementControls.filter(item => item.checked);
    if (!selected.length) throw new MetaApiError('请先选择手动版位，再上传图片');
    if (selected.some(item => item.id === 'audience_network/rewarded_video')) {
      throw new MetaApiError('已选 Audience Network 激励视频版位不能使用图片，请调整版位或使用视频');
    }
  }
}

export function validateImageFileSize(byteLength: number): void {
  if (byteLength > 30 * 1024 * 1024) throw new MetaApiError('图片不能超过本软件上传上限 30 MB');
}
