import type { AutomationConfig, PlannedTask } from '../../../../shared/types.js';
import {
  buildNonOriginalPostStorySpec,
  readNonOriginalPostStoryId,
  type MetaCopyPreparation,
  type MetaPreparedAd,
  type MetaSourceAd,
  type MetaSourceAdSet,
  type MetaSourcePost
} from './standard/metaNonOriginalPostCreative.js';
import type { MetaGraphGatewayLike } from '../metaGraphGateway.js';
import { MetaApiError } from '../metaApiErrors.js';
import type {
  MetaRequest,
  MetaResponseBody
} from '../metaApiContracts.js';
import {
  buildMetaAdSetAdsRequest,
  buildMetaCampaignAdSetsRequest,
  buildMetaCopiedAdSetBudgetContextRequest,
  buildMetaCopyRequest,
  buildCopyEnhancements,
  buildMetaCreateAdRequest,
  buildMetaCreateAdSetRequest,
  buildMetaCreateCreativeRequest,
  buildMetaPageAccessTokensRequest,
  buildMetaPostCopyUpdateRequest,
  buildMetaSourcePostRequest,
  hasBudgetValue,
  readCopiedObjectId,
  readOriginalPostStoryId,
  readPageIdFromStoryId,
  shouldCreateOriginalPostCreative,
  taskCreatesCreative,
  usesOriginalPostCreative
} from './metaCopyRequests.js';

import { listMetaPages } from '../graphPagination.js';
import type {
  MetaCopyResponse,
  MetaLayeredCopyOptions,
  MetaLayeredCopyResponse,
  MetaUpdateResponse
} from '../metaApiDomainTypes.js';

export type { MetaCopyPreparation } from './standard/metaNonOriginalPostCreative.js';

interface MetaPageAccessRecord extends MetaPageRecord {
  access_token?: string;
}
interface MetaPageRecord { id?: string; name?: string; tasks?: unknown }

interface MetaCopiedAdSetBudgetContext extends MetaResponseBody {
  campaign_id?: string;
  campaign?: {
    id?: string;
    daily_budget?: string;
    lifetime_budget?: string;
  };
}

export class MetaCopyService {
  constructor(private readonly gateway: MetaGraphGatewayLike) {}

  async prepareCopy(task: PlannedTask, config: AutomationConfig): Promise<MetaCopyPreparation | undefined> {
    if (task.copyInteractionMode !== 'non-original-post') {
      return undefined;
    }

    let pageAccessTokensPromise: Promise<Map<string, string>> | undefined;
    const getPageAccessToken = async (pageId: string): Promise<string> => {
      pageAccessTokensPromise ??= this.loadPageAccessTokens(config);
      const pageAccessToken = (await pageAccessTokensPromise).get(pageId);
      if (!pageAccessToken) {
        throw new MetaApiError(
          `当前授权用户未返回 Page ${pageId} 的 Page Access Token，请确认该主页仍由当前用户管理并重新完成 Facebook 授权`,
          200
        );
      }
      return pageAccessToken;
    };

    if (task.sourceType === 'campaign') {
      const sourceAdSets = await this.listCampaignAdSets(task.sourceId, config);
      if (sourceAdSets.length === 0) {
        throw new MetaApiError('源广告系列下没有广告组，无法执行非原帖复制');
      }
      const adSets = [];
      for (const sourceAdSet of sourceAdSets) {
        if (!sourceAdSet.id) {
          throw new MetaApiError('源广告系列包含缺少 ID 的广告组，无法执行非原帖复制');
        }
        const sourceAds = await this.listAdSetAds(sourceAdSet.id, config);
        if (sourceAds.length === 0) {
          throw new MetaApiError(`源广告组 ${sourceAdSet.name?.trim() || sourceAdSet.id} 下没有广告，无法执行非原帖复制`);
        }
        adSets.push({
          sourceAdSet,
          ads: await this.prepareNonOriginalPostAds(sourceAds, config, getPageAccessToken)
        });
      }
      return { mode: 'non-original-post', sourceType: task.sourceType, sourceId: task.sourceId, adSets, ads: [] };
    }

    const sourceAds = await this.listAdSetAds(task.sourceId, config);
    if (sourceAds.length === 0) {
      throw new MetaApiError(`源广告组 ${task.sourceId} 下没有广告，无法执行非原帖复制`);
    }
    return {
      mode: 'non-original-post',
      sourceType: task.sourceType,
      sourceId: task.sourceId,
      adSets: [],
      ads: await this.prepareNonOriginalPostAds(sourceAds, config, getPageAccessToken)
    };
  }

  async copyObject(task: PlannedTask, config: AutomationConfig): Promise<MetaCopyResponse> {
    const request = buildMetaCopyRequest(task, config);
    const body = await this.sendRequest(request, config);
    const newObjectId = readCopiedObjectId(body, task.sourceType);

    if (!newObjectId) {
      throw new MetaApiError('Meta API 未返回新对象 ID');
    }

    return { id: newObjectId };
  }

  async updateCopiedObject(
    newObjectId: string,
    task: PlannedTask,
    config: AutomationConfig
  ): Promise<MetaUpdateResponse> {
    const parentCampaignHasBudget = task.sourceType === 'adset'
      ? await this.parentCampaignHasBudget(newObjectId, config)
      : false;
    const body = await this.sendRequest(
      buildMetaPostCopyUpdateRequest(newObjectId, task, config, {
        skipAdSetBudget: parentCampaignHasBudget
      }),
      config
    );

    if (body.success === false) {
      throw new MetaApiError('Meta API 未确认更新成功');
    }

    return parentCampaignHasBudget
      ? {
          adSetBudgetSkipped: true,
          budgetSkipReason: '父级广告系列已设置预算，广告组不能同时设置预算'
        }
      : emptyUpdateResponse();
  }

  async completeLayeredCopy(
    newObjectId: string,
    task: PlannedTask,
    config: AutomationConfig,
    options: MetaLayeredCopyOptions = {}
  ): Promise<MetaLayeredCopyResponse> {
    if (task.copyInteractionMode === 'non-original-post'
      && (!options.preparation || options.preparation.sourceId !== task.sourceId)) {
      throw new MetaApiError('非原帖复制缺少有效的素材预检查结果，已停止创建以避免产生半成品');
    }
    if (task.sourceType === 'campaign') {
      return this.copyCampaignChildren(newObjectId, task, config, options, options.preparation);
    }

    if (task.sourceType === 'adset') {
      return this.copyAdSetAds(task.sourceId, newObjectId, task, config, options, options.preparation);
    }

    return emptyLayeredCopy(false);
  }

  private async copyCampaignChildren(
    newCampaignId: string,
    task: PlannedTask,
    config: AutomationConfig,
    options: MetaLayeredCopyOptions,
    preparation?: MetaCopyPreparation
  ): Promise<MetaLayeredCopyResponse> {
    const preparedAdSets = preparation?.sourceType === 'campaign' ? preparation.adSets : undefined;
    if (!preparedAdSets) {
      reportLayeredCopyProgress(options, `查询源广告系列 ${task.sourceId} 下的广告组`);
    }
    const sourceAdSets = preparedAdSets?.map((entry) => entry.sourceAdSet)
      ?? await this.listCampaignAdSets(task.sourceId, config);
    reportLayeredCopyProgress(options, `已找到 ${sourceAdSets.length} 个源广告组`);
    if (sourceAdSets.length === 0) {
      throw new MetaApiError('源广告系列下没有广告组，无法分层复制广告内容');
    }

    const summary = emptyLayeredCopy(true);
    for (const sourceAdSet of sourceAdSets) {
      if (!sourceAdSet.id) {
        continue;
      }

      const preparedAds = preparedAdSets?.find((entry) => entry.sourceAdSet.id === sourceAdSet.id)?.ads;
      if (!preparedAds) {
        reportLayeredCopyProgress(options, `查询源广告组 ${sourceAdSet.id} 下的广告`);
      }
      const sourceAds = preparedAds?.map((entry) => entry.sourceAd)
        ?? await this.listAdSetAds(sourceAdSet.id, config);
      reportLayeredCopyProgress(options, `已找到 ${sourceAds.length} 条源广告`);
      if (sourceAds.length === 0) {
        throw new MetaApiError(`源广告组 ${sourceAdSet.id} 下没有广告，无法分层复制广告内容`);
      }

      reportLayeredCopyProgress(options, `创建新广告组：${formatMetaObjectName(sourceAdSet.name, sourceAdSet.id)}`);
      const newAdSetId = await this.createAdSet(sourceAdSet, newCampaignId, task, config);
      reportLayeredCopyProgress(options, `已创建新广告组 ${newAdSetId}`);
      summary.adsetsCreated += 1;
      const adSummary = await this.createAdsForAdSet(sourceAds, newAdSetId, task, config, options, preparedAds);
      summary.adsCreated += adSummary.adsCreated;
      summary.creativesCreated += adSummary.creativesCreated;
    }

    if (summary.adsCreated === 0) {
      throw new MetaApiError('分层复制没有创建任何广告，请检查源广告内容');
    }

    return summary;
  }

  private async copyAdSetAds(
    sourceAdSetId: string,
    newAdSetId: string,
    task: PlannedTask,
    config: AutomationConfig,
    options: MetaLayeredCopyOptions,
    preparation?: MetaCopyPreparation
  ): Promise<MetaLayeredCopyResponse> {
    const preparedAds = preparation?.sourceType === 'adset' ? preparation.ads : undefined;
    if (!preparedAds) {
      reportLayeredCopyProgress(options, `查询源广告组 ${sourceAdSetId} 下的广告`);
    }
    const sourceAds = preparedAds?.map((entry) => entry.sourceAd)
      ?? await this.listAdSetAds(sourceAdSetId, config);
    reportLayeredCopyProgress(options, `已找到 ${sourceAds.length} 条源广告`);
    if (sourceAds.length === 0) {
      throw new MetaApiError(`源广告组 ${sourceAdSetId} 下没有广告，无法分层复制广告内容`);
    }

    const summary = await this.createAdsForAdSet(sourceAds, newAdSetId, task, config, options, preparedAds);
    return {
      required: true,
      adsetsCreated: 0,
      adsCreated: summary.adsCreated,
      creativesCreated: summary.creativesCreated
    };
  }

  private async createAdsForAdSet(
    sourceAds: MetaSourceAd[],
    newAdSetId: string,
    task: PlannedTask,
    config: AutomationConfig,
    options: MetaLayeredCopyOptions,
    preparedAds?: MetaPreparedAd[]
  ): Promise<Pick<MetaLayeredCopyResponse, 'adsCreated' | 'creativesCreated'>> {
    const summary = { adsCreated: 0, creativesCreated: 0 };

    for (const sourceAd of sourceAds) {
      const preparedAd = preparedAds?.find((entry) => entry.sourceAd.id === sourceAd.id);
      const creativeId = await this.resolveCreativeId(sourceAd, task, config, preparedAd?.objectStorySpec);
      const creativeCreated = taskCreatesCreative(task);
      const usesInlineOriginalPostEnhancements = shouldCreateOriginalPostCreative(task);
      const creativeMode = usesOriginalPostCreative(task)
        ? (usesInlineOriginalPostEnhancements ? '原帖内联增强' : `原帖 ${creativeId}`)
        : `新素材 ${creativeId}`;
      reportLayeredCopyProgress(
        options,
        `创建广告：${formatMetaObjectName(sourceAd.name, sourceAd.id)}（${creativeMode}）`
      );
      const ad = await this.sendRequest(buildMetaCreateAdRequest(sourceAd, newAdSetId, creativeId, task, config), config);
      if (!ad.id) {
        throw new MetaApiError('Meta API 未返回新广告 ID');
      }
      reportLayeredCopyProgress(options, `已创建广告 ${ad.id}`);
      summary.adsCreated += 1;
      await this.verifyEnhancements(ad.id, sourceAd, task, config, options, preparedAd?.objectStorySpec);
      if (creativeCreated) {
        summary.creativesCreated += 1;
      }
    }

    return summary;
  }

  private async verifyEnhancements(
    adId: string, sourceAd: MetaSourceAd, task: PlannedTask, config: AutomationConfig,
    options: MetaLayeredCopyOptions, preparedStory?: Record<string, unknown>
  ): Promise<void> {
    if (!sourceAd.creative) return;
    const expected = buildCopyEnhancements({
      ...sourceAd.creative, ...(preparedStory ? { object_story_spec: preparedStory } : {})
    }, task);
    if (!expected) return;
    try {
      const actual = await this.gateway.get<MetaResponseBody & {
        creative?: {
          degrees_of_freedom_spec?: { creative_features_spec?: Record<string, { enroll_status?: string }> };
          asset_feed_spec?: { audios?: Array<{ type?: string }> };
        };
      }>(adId, 'id,creative{degrees_of_freedom_spec,asset_feed_spec}', config);
      const features = actual.creative?.degrees_of_freedom_spec?.creative_features_spec;
      const missing = Object.entries(expected.creative_features_spec)
        .filter(([key, value]) => features?.[key]?.enroll_status !== value.enroll_status)
        .map(([key]) => key);
      if (task.enableAdvancedCreativeEnhancements
        && !actual.creative?.asset_feed_spec?.audios?.some((audio) => audio.type === 'random')) {
        missing.push('asset_feed_spec.audios');
      }
      reportLayeredCopyProgress(options, `广告 ${adId} 增强配置回读：${missing.length ? `未确认 ${missing.join('、')}` : '请求字段一致'}；API 回传不代表后台全部开启，请按素材类型核对润色、详情展示和特效等适用增强`);
    } catch (error) {
      reportLayeredCopyProgress(options, `广告 ${adId} 已创建，增强回读失败：${error instanceof Error ? error.message : '未知错误'}；请在 Ads Manager 核对，不重复创建`);
    }
  }

  private async resolveCreativeId(
    sourceAd: MetaSourceAd,
    task: PlannedTask,
    config: AutomationConfig,
    preparedObjectStorySpec?: Record<string, unknown>
  ): Promise<string> {
    const sourceCreative = sourceAd.creative;
    if (!sourceCreative) {
      throw new MetaApiError(`源广告 ${sourceAd.id ?? sourceAd.name ?? ''} 缺少广告素材，无法创建广告`);
    }

    if (usesOriginalPostCreative(task)) {
      if (shouldCreateOriginalPostCreative(task)) {
        const storyId = readOriginalPostStoryId(sourceCreative);
        if (!storyId) {
          throw new MetaApiError('源广告素材缺少 object_story_id，无法创建带素材增强的原贴广告');
        }
        return sourceCreative.id ?? storyId;
      }

      if (!sourceCreative.id) {
        throw new MetaApiError('源广告素材缺少 creative ID，无法创建原贴广告');
      }
      return sourceCreative.id;
    }

    const creative = await this.sendRequest(
      buildMetaCreateCreativeRequest(sourceCreative, task, config, preparedObjectStorySpec),
      config
    );
    if (!creative.id) {
      throw new MetaApiError('Meta API 未返回新广告素材 ID');
    }
    return creative.id;
  }

  private async prepareNonOriginalPostAds(
    sourceAds: MetaSourceAd[],
    config: AutomationConfig,
    getPageAccessToken: (pageId: string) => Promise<string>
  ): Promise<MetaPreparedAd[]> {
    const preparedAds: MetaPreparedAd[] = [];
    for (const sourceAd of sourceAds) {
      const creative = sourceAd.creative;
      if (!creative) {
        throw new MetaApiError(`源广告 ${sourceAd.name?.trim() || sourceAd.id || '未命名'} 缺少广告素材`);
      }
      let sourcePost: MetaSourcePost | undefined;
      if (!creative.object_story_spec) {
        const storyId = readNonOriginalPostStoryId(creative);
        if (!storyId) {
          throw new MetaApiError(`源广告 ${sourceAd.name?.trim() || sourceAd.id || '未命名'} 缺少可读取的帖子来源`);
        }
        const pageId = readPageIdFromStoryId(storyId);
        const pageAccessToken = await getPageAccessToken(pageId);
        sourcePost = await this.sendRequest<MetaSourcePost>(
          buildMetaSourcePostRequest(storyId, pageAccessToken, config),
          config
        );
      }
      preparedAds.push({ sourceAd, objectStorySpec: buildNonOriginalPostStorySpec(sourceAd, sourcePost) });
    }
    return preparedAds;
  }

  private async loadPageAccessTokens(config: AutomationConfig): Promise<Map<string, string>> {
    const records = await this.listPaged<MetaPageAccessRecord>(
      buildMetaPageAccessTokensRequest(config),
      'Page Access Token 列表',
      config
    );
    const tokens = new Map<string, string>();
    for (const record of records) {
      const pageId = record.id?.trim();
      const pageAccessToken = record.access_token?.trim();
      if (pageId && pageAccessToken) tokens.set(pageId, pageAccessToken);
    }
    return tokens;
  }

  private async listCampaignAdSets(campaignId: string, config: AutomationConfig): Promise<MetaSourceAdSet[]> {
    return this.listPaged(
      buildMetaCampaignAdSetsRequest(campaignId, config),
      `广告系列 ${campaignId} 广告组列表`,
      config
    );
  }

  private async listAdSetAds(adSetId: string, config: AutomationConfig): Promise<MetaSourceAd[]> {
    return this.listPaged(
      buildMetaAdSetAdsRequest(adSetId, config),
      `广告组 ${adSetId} 广告列表`,
      config
    );
  }

  private async listPaged<T>(
    initialRequest: MetaRequest,
    label: string,
    config: AutomationConfig
  ): Promise<T[]> {
    return listMetaPages(this.gateway, initialRequest, label, config);
  }

  private async createAdSet(
    sourceAdSet: MetaSourceAdSet,
    newCampaignId: string,
    task: PlannedTask,
    config: AutomationConfig
  ): Promise<string> {
    const body = await this.sendRequest(buildMetaCreateAdSetRequest(sourceAdSet, newCampaignId, task, config), config);
    if (!body.id) {
      throw new MetaApiError('Meta API 未返回新广告组 ID');
    }
    return body.id;
  }

  private async parentCampaignHasBudget(newAdSetId: string, config: AutomationConfig): Promise<boolean> {
    const context = await this.sendRequest<MetaCopiedAdSetBudgetContext>(
      buildMetaCopiedAdSetBudgetContextRequest(newAdSetId, config),
      config
    );

    return hasBudgetValue(context.campaign?.daily_budget) || hasBudgetValue(context.campaign?.lifetime_budget);
  }

  private async sendRequest<T extends MetaResponseBody = MetaResponseBody>(
    request: MetaRequest,
    config: AutomationConfig
  ): Promise<T> {
    return this.gateway.request<T>(request, config);
  }
}

function emptyLayeredCopy(required: boolean): MetaLayeredCopyResponse {
  return {
    required,
    adsetsCreated: 0,
    adsCreated: 0,
    creativesCreated: 0
  };
}

function reportLayeredCopyProgress(options: MetaLayeredCopyOptions, message: string): void {
  options.onProgress?.(message);
}

function formatMetaObjectName(name: string | undefined, id: string | undefined): string {
  return name?.trim() || id || '未命名';
}

function emptyUpdateResponse(): MetaUpdateResponse {
  return {
    adSetBudgetSkipped: false,
    budgetSkipReason: ''
  };
}
