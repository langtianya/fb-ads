import { readFile } from 'node:fs/promises';
import { imagePixelFingerprint } from './imagePixels.js';
import { downloadAdImage, type AdImageDownloader } from './imageDownload.js';
import { basename, extname } from 'node:path';
import { imageSize } from 'image-size';
import type { AutomationConfig, CreateAdApiMaterialAsset, FacebookPageAsset, MetaPixelAsset, PlannedTask } from '../../../../../shared/types.js';
import type { MetaGraphGatewayLike } from '../../metaGraphGateway.js';
import type { MetaResponseBody } from '../../metaApiContracts.js';
import type { MetaAssetService } from '../../assets/metaAssetService.js';
import { MetaApiError } from '../../metaApiErrors.js';
import { buildCreateAdEnhancements, buildCreateAdMusic, compareCreateAdEnhancements, createAdEnhancementCoverageNotes } from './creativeEnhancements.js';
import { preflightCreateAdApi, readCreateAdAccount } from './preflight.js';
import { listCreateAdMaterialLibrary } from './materialLibrary.js';
import { validateCreateAdImage, validateImageFileSize } from './imageValidation.js';
import {
  adRequest,
  adSetRequest,
  buildCreateAdApiStorySpec,
  campaignRequest,
  creativeRequest,
  flexibleAdRequest
} from './payloadBuilders.js';
import { readDirectCreativeKind } from '../../../../../shared/directCreateAd.js';
import type {
  CreateAdApiExecutionOptions,
  CreateAdApiResult,
  CreateAdApiStage,
  CreatedMetaObject
} from './types.js';

export class CreateAdApiService {
  constructor(
    private readonly gateway: MetaGraphGatewayLike,
    private readonly assets: Pick<MetaAssetService, 'listPages' | 'listCreateAdPixels'>,
    private readonly downloadImage: AdImageDownloader = downloadAdImage
  ) {}

  private get operations(): CreateAdApiDependencies {
    return Object.assign(this.gateway, {
      listPages: this.assets.listPages.bind(this.assets),
      listCreateAdPixels: this.assets.listCreateAdPixels.bind(this.assets)
    });
  }

  listMaterials(accountId: string, config: AutomationConfig, includeUnavailableVideos = false, imagesOnly = false) {
    return listCreateAdMaterialLibrary(
      this.operations,
      accountId,
      config,
      includeUnavailableVideos,
      imagesOnly
    );
  }

  listPixels(accountId: string, config: AutomationConfig) {
    return this.operations.listCreateAdPixels(accountId, config);
  }

  async uploadMaterial(accountId: string, filePath: string, config: AutomationConfig): Promise<CreateAdApiMaterialAsset> {
    const normalizedAccountId = accountId.trim();
    if (!normalizedAccountId) throw new MetaApiError('请先选择目标广告账户');
    const name = basename(filePath);
    const extension = extname(name).slice(1).toLowerCase();
    const kind = imageMimeTypes[extension] ? 'image' : videoMimeTypes[extension] ? 'video' : null;
    if (!kind) throw new MetaApiError('图片仅支持 JPG、PNG；视频支持 MP4、MOV、AVI、M4V');
    const bytes = await readFile(filePath);
    if (!bytes.length) throw new MetaApiError('素材文件为空，无法上传');
    let dimensions: { width?: number; height?: number } = {};
    if (kind === 'image') {
      validateImageFileSize(bytes.byteLength);
      try {
        const detected = imageSize(bytes);
        if (!['jpg', 'png'].includes(detected.type ?? '')) throw new Error('Unsupported image content');
        dimensions = { width: detected.width, height: detected.height };
      } catch {
        throw new MetaApiError('无法读取图片尺寸，请选择有效的 JPG 或 PNG 图片');
      }
      const width = dimensions.width ?? 0;
      const height = dimensions.height ?? 0;
      validateCreateAdImage(width, height, config.createAdApi.format, config);
    }

    if (kind === 'image') {
      const existing = await this.gateway.listAll<{ hash?: string; url?: string; status?: string; name?: string; width?: number; height?: number }>(
        `${normalizedAccountId}/adimages`, 'hash,name,width,height,url,status', config, { label: '查找同名同尺寸图片' }
      );
      let localPixels: string | undefined;
      // Metadata narrows candidates; only decoded pixels prove equality. No local persistence.
      for (const image of existing) {
        if (image.status === 'DELETED' || image.name !== name
          || image.width !== dimensions.width || image.height !== dimensions.height) continue;
        if (!image.hash || !image.url) throw new MetaApiError('账户图片缺少 hash 或下载地址，无法完成重复检查，已停止上传');
        localPixels ??= imagePixelFingerprint(bytes);
        const remote = await this.downloadImage(image.url, config);
        if (imagePixelFingerprint(remote) === localPixels) {
          return { kind, id: image.hash, name, ...dimensions, uploadOutcome: 'matched' };
        }
      }
    }

    const form = new FormData();
    form.append(kind === 'image' ? 'filename' : 'source', new Blob([bytes], { type: (kind === 'image' ? imageMimeTypes : videoMimeTypes)[extension]! }), name);
    form.append('access_token', config.accessToken.trim());
    const response = await this.gateway.request<UploadedMaterialResponse>({
      method: 'POST',
      url: `${normalizedAccountId}/${kind === 'image' ? 'adimages' : 'advideos'}`,
      payload: { access_token: config.accessToken.trim() },
      body: form
    }, config);
    if (kind === 'image') {
      const hash = Object.values(response.images ?? {}).find((image) => image.hash?.trim())?.hash?.trim();
      if (!hash) throw new MetaApiError('图片上传未返回素材 hash');
      return { kind, id: hash, name, ...dimensions, uploadOutcome: 'uploaded' };
    }
    if (!response.id?.trim()) throw new MetaApiError('视频上传未返回视频 ID');
    return { kind, id: response.id.trim(), name, status: 'processing', uploadOutcome: 'uploaded' };
  }

  readAccount(accountId: string, config: AutomationConfig) {
    return readCreateAdAccount(this.operations, accountId, config);
  }

  async searchInterests(query: string, config: AutomationConfig) {
    const q = query.trim();
    if (!q || q.length > 200) throw new MetaApiError('请输入 1–200 个字符的兴趣名称');
    const body = await this.gateway.request<import('../../metaApiContracts.js').MetaResponseBody & { data?: Array<{ id?: string; name?: string }> }>({
      method: 'GET',
      url: 'search',
      payload: { type: 'adinterest', q, limit: 100, locale: 'zh_CN' }
    }, config);
    const candidates = new Map<string, import('../../../../../shared/adsManagerSuggestedAudience.js').AdsManagerDetailedTargetingTarget>();
    for (const row of body.data ?? []) {
      if (!row.id || !/^\d+$/.test(row.id) || !row.name?.trim()) continue;
      candidates.set(row.id, {
        id: row.id, name: row.name.trim(), category: 'interest', type: 'interests', uniqueId: `interests.${row.id}`
      });
    }
    return [...candidates.values()];
  }

  async execute(
    task: PlannedTask,
    config: AutomationConfig,
    options: CreateAdApiExecutionOptions = {}
  ): Promise<CreateAdApiResult> {
    if (task.createAdContext.type !== 'api') {
      throw new MetaApiError('任务不是 API 创建广告');
    }
    config = { ...config, accountId: task.accountId, currency: task.currency, timezone: task.timezone,
      createAdApi: task.createAdContext };

    const created: CreatedMetaObject[] = [];
    try {
      reportStage(options, 'budget-preflight', 'started');
      const prepared = await preflightCreateAdApi(this.operations, task, config);
      reportStage(options, 'budget-preflight', 'completed');

      reportStage(options, 'campaign', 'started');
      const campaignId = readId(
        await this.operations.request(
          campaignRequest(task),
          config
        ),
        'Campaign'
      );
      created.push({ type: 'campaign', id: campaignId });
      await options.onObjectCreated?.({ type: 'campaign', id: campaignId });
      reportStage(options, 'campaign', 'completed');

      reportStage(options, 'adset', 'started');
      const adsetId = readId(
        await this.operations.request(
          adSetRequest(campaignId, task),
          config
        ),
        'Ad Set'
      );
      created.push({ type: 'adset', id: adsetId });
      await options.onObjectCreated?.({ type: 'adset', id: adsetId });
      reportStage(options, 'adset', 'completed');

      let adId: string;
      if (prepared.kind === 'flexible') {
        reportStage(options, 'ad', 'started');
        adId = readId(
          await this.operations.request(
            flexibleAdRequest(adsetId, prepared, task),
            config
          ),
          'Ad'
        );
      } else {
        reportStage(options, 'creative', 'started');
        const story = buildCreateAdApiStorySpec(prepared, task);
        const creativeId = readId(
          await this.operations.request(creativeRequest(story, task, prepared), config),
          'Creative'
        );
        created.push({ type: 'creative', id: creativeId });
        await options.onObjectCreated?.({ type: 'creative', id: creativeId });
        reportStage(options, 'creative', 'completed');

        reportStage(options, 'ad', 'started');
        adId = readId(
          await this.operations.request(adRequest(adsetId, creativeId, task), config),
          'Ad'
        );
      }
      created.push({ type: 'ad', id: adId });
      await options.onObjectCreated?.({ type: 'ad', id: adId });
      reportStage(options, 'ad', 'completed');

      // Read-only verification must never turn a successful creation into a retryable failure.
      const expected = buildCreateAdEnhancements(prepared, task);
      const expectedMusic = buildCreateAdMusic(prepared, task);
      let enhancementVerification: NonNullable<CreateAdApiResult['enhancementVerification']>;
      try {
        const readback = await this.operations.get<{
          id?: string;
          creative?: { degrees_of_freedom_spec?: unknown; asset_feed_spec?: unknown };
        }>(adId, 'id,creative{degrees_of_freedom_spec,asset_feed_spec}', config);
        enhancementVerification = compareCreateAdEnhancements(
          expected, readback.creative?.degrees_of_freedom_spec, expectedMusic, readback.creative?.asset_feed_spec
        );
      } catch (error) {
        enhancementVerification = {
          ...compareCreateAdEnhancements(expected, undefined, expectedMusic),
          error: error instanceof Error ? error.message : '增强配置读取失败'
        };
      }

      // Never create an initially active campaign: if the UI requested ACTIVE,
      // enable it only after the complete campaign tree exists successfully.
      if (task.initialStatus === 'ACTIVE') {
        reportStage(options, 'campaign-activation', 'started');
        await this.operations.request({
          method: 'POST',
          url: campaignId,
          payload: { status: 'ACTIVE' }
        }, config);
        reportStage(options, 'campaign-activation', 'completed');
      }

      // Account-level delivery limits are not exposed by the ad creation
      // response. Read them once after the full tree is created so callers can
      // distinguish "API created" from "created but not deliverable".
      let deliveryStatus: string | undefined;
      try {
        const account = await this.operations.get<MetaResponseBody & {
          account_status?: number | string;
          amount_spent?: number | string;
          spend_cap?: number | string;
        }>(task.accountId, 'id,account_status,amount_spent,spend_cap', config);
        const spent = Number(account.amount_spent);
        const cap = Number(account.spend_cap);
        if (Number.isFinite(spent) && Number.isFinite(cap) && cap > 0 && spent >= cap) {
          deliveryStatus = '达到账户花费限额';
        } else if (account.account_status !== undefined && Number(account.account_status) !== 1) {
          deliveryStatus = '账户不可投放';
        }
      } catch {
        // Status probing is diagnostic only; never turn a completed creation
        // into a failed/retryable write.
      }

      return {
        ...(deliveryStatus ? { deliveryStatus } : {}),
        enhancementVerification,
        enhancementCoverageNotes: createAdEnhancementCoverageNotes(task),
        id: campaignId,
        creativeKind: readDirectCreativeKind(task.createAdContext),
        createdObjects: created
      };
    } catch (error) {
      if (created.length && error instanceof Error) {
        throw new MetaApiError(
          `${error.message}；已创建对象：${created.map((item) => `${item.type}:${item.id}`).join('、')}。不会自动删除或重试 POST。`,
          error instanceof MetaApiError ? error.code : 0,
          error instanceof MetaApiError ? error.status : 0
        );
      }
      throw error;
    }
  }
}

const imageMimeTypes: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png'
};
const videoMimeTypes: Record<string, string> = {
  mp4: 'video/mp4', mov: 'video/quicktime', avi: 'video/x-msvideo', m4v: 'video/x-m4v'
};
interface UploadedMaterialResponse extends MetaResponseBody {
  images?: Record<string, { hash?: string }>;
}

export interface CreateAdApiDependencies extends MetaGraphGatewayLike {
  listPages(config: AutomationConfig): Promise<FacebookPageAsset[]>;
  listCreateAdPixels(accountId: string, config: AutomationConfig): Promise<MetaPixelAsset[]>;
}

function reportStage(
  options: CreateAdApiExecutionOptions,
  stage: CreateAdApiStage,
  status: 'started' | 'completed'
): void {
  options.onStageProgress?.({ stage, status });
}

function readId(body: { id?: string }, label: string): string {
  if (!body.id) {
    throw new MetaApiError(`Meta API 未返回 ${label} ID`);
  }
  return body.id;
}
