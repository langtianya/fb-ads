import { createHash } from 'node:crypto';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { imageSize } from 'image-size';
import { MetaApiError } from '../../metaApiErrors.js';

/** Exact RGBA comparison: ignore file metadata, retain alpha and every decoded pixel. */
export function imagePixelFingerprint(bytes: Buffer): string {
  try {
    const info = imageSize(bytes);
    if (!info.width || !info.height || info.width * info.height > 40_000_000) throw new Error('Image too large');
    const decoded = info.type === 'jpg'
      ? jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 40, maxMemoryUsageInMB: 256, tolerantDecoding: false })
      : info.type === 'png' ? PNG.sync.read(bytes, { checkCRC: true }) : undefined;
    if (!decoded) throw new Error('Unsupported image');
    return `${decoded.width}x${decoded.height}:${createHash('sha256').update(decoded.data).digest('hex')}`;
  } catch {
    throw new MetaApiError('图片像素解码失败或超过 4000 万像素，无法完成重复检查，已停止上传');
  }
}
