import type {
  AutomationConfig,
  CreateAdApiMaterialAsset
} from '../../../../../shared/types.js';
import type { MetaGraphGatewayLike } from '../../metaGraphGateway.js';
import { MetaApiError } from '../../metaApiErrors.js';

export const CREATE_AD_IMAGE_MIN_WIDTH = 600;
export const CREATE_AD_IMAGE_MIN_HEIGHT = 750;

interface ImageRow {
  hash?: string;
  name?: string;
  url?: string;
  width?: number;
  height?: number;
}

interface VideoRow {
  id?: string;
  title?: string;
  picture?: string;
  length?: number;
  status?: {
    video_status?: string;
    processing_phase?: { status?: string };
    uploading_phase?: { status?: string };
  };
}

export async function listCreateAdMaterialLibrary(
  operations: MetaGraphGatewayLike,
  accountId: string,
  config: AutomationConfig,
  includeUnavailableVideos = false,
  imagesOnly = false
): Promise<CreateAdApiMaterialAsset[]> {
  if (!accountId.trim()) return [];
  const images = await operations.listAll<ImageRow>(
    `${accountId}/adimages`,
    'hash,name,url,width,height',
    config,
    { label: '图片素材库' }
  );
  const videos = imagesOnly ? [] : await operations.listAll<VideoRow>(
    `${accountId}/advideos`,
    'id,title,picture,length,status',
    config,
    { label: '视频素材库' }
  );
  const imageAssets = images.flatMap((image): CreateAdApiMaterialAsset[] => {
    const id = image.hash?.trim();
    if (!id) return [];
    const width = image.width;
    const height = image.height;
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height)
      || (width as number) < CREATE_AD_IMAGE_MIN_WIDTH || (height as number) < CREATE_AD_IMAGE_MIN_HEIGHT) return [];
    return [{
      kind: 'image',
      id,
      name: image.name?.trim() || id,
      ...(image.url ? { pictureUrl: image.url } : {}),
      ...(Number.isFinite(image.width) ? { width: image.width } : {}),
      ...(Number.isFinite(image.height) ? { height: image.height } : {})
    }];
  });
  const videoAssets = videos.flatMap((video): CreateAdApiMaterialAsset[] => {
    const id = video.id?.trim();
    if (!id) return [];
    const status = readVideoStatus(video);
    if (!includeUnavailableVideos && status && !isReadyStatus(status)) return [];
    return [{
      kind: 'video',
      id,
      name: video.title?.trim() || id,
      ...(video.picture ? { pictureUrl: video.picture } : {}),
      ...(Number.isFinite(video.length) ? { duration: video.length } : {}),
      ...(status ? { status } : {})
    }];
  });
  // Video materials are intentionally excluded from the selectable library.
  // Keep the API read above unchanged so the account query remains stable, but
  // never expose any video asset to the renderer or selected-material lookup.
  void videoAssets;
  return imageAssets;
}

export async function readSelectedCreateAdMaterials(
  operations: MetaGraphGatewayLike,
  accountId: string,
  selected: Array<Pick<CreateAdApiMaterialAsset, 'id' | 'kind'>>,
  config: AutomationConfig
): Promise<CreateAdApiMaterialAsset[]> {
  const library = await listCreateAdMaterialLibrary(operations, accountId, config);
  return selected.map(item => {
    const asset = library.find(candidate => candidate.id === item.id.trim() && candidate.kind === item.kind);
    if (!asset) throw new MetaApiError('目标账户素材不可用或类型不匹配：' + item.id);
    if (asset.kind === 'video' && !asset.pictureUrl) throw new MetaApiError('视频未返回可用封面，请等待处理完成后重新查询：' + item.id);
    return asset;
  });
}

function readVideoStatus(video: VideoRow): string {
  return (
    video.status?.video_status
    ?? video.status?.processing_phase?.status
    ?? video.status?.uploading_phase?.status
    ?? ''
  ).trim().toLowerCase();
}

function isReadyStatus(status: string): boolean {
  return ['ready', 'complete', 'completed', 'success', 'succeeded'].includes(status);
}
