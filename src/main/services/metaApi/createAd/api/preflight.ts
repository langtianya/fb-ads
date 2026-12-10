import type { AdAccountOption, AutomationConfig, PlannedTask } from '../../../../../shared/types.js';
import { isBlockingValidationError, validateDirectCreateAd } from '../../../../../shared/directCreateAd.js';
import type { CreateAdApiDependencies } from './createAdApiService.js';
import type { MetaGraphGatewayLike } from '../../metaGraphGateway.js';
import { MetaApiError } from '../../metaApiErrors.js';
import { readSelectedCreateAdMaterials } from './materialLibrary.js';
import type { CreateAdCreative } from './types.js';
import { validateCreateAdImage } from './imageValidation.js';

export async function readCreateAdAccount(operations: MetaGraphGatewayLike, id: string, config: AutomationConfig): Promise<AdAccountOption> {
  if (!id.trim()) throw new MetaApiError('请选择目标广告账户');
  const account = await operations.get<AdAccountOption>(id, 'id,name,account_status,currency,timezone_name', config);
  if (!account.id || normalize(account.id) !== normalize(id)) throw new MetaApiError('目标账户预检失败');
  if (Number(account.account_status) !== 1) throw new MetaApiError('目标账户当前不可投放');
  if (!account.currency || !account.timezone_name) throw new MetaApiError('目标账户未返回币种或时区');
  return account;
}

export async function preflightCreateAdApi(operations: CreateAdApiDependencies, task: PlannedTask, config: AutomationConfig): Promise<CreateAdCreative> {
  if (task.operationMode !== 'create-ad' || task.createAdContext.type !== 'api') throw new MetaApiError('API 创建服务收到非 API 创建任务');
  const context = task.createAdContext;
  const errors = validateDirectCreateAd(task, context);
  if (errors.some(isBlockingValidationError)) throw new MetaApiError(errors.filter(isBlockingValidationError).map(error => error.message).join('；'));
  if (normalize(task.accountId) !== normalize(context.targetAccountId)) throw new MetaApiError('任务账户与目标账户不一致');
  const account = await readCreateAdAccount(operations, context.targetAccountId, config);
  if (account.currency !== task.currency || account.timezone_name !== task.timezone) throw new MetaApiError('账户币种或时区已变化，请重新查询目标资产并生成预览');
  if (!Number.isFinite(Date.parse(task.scheduledStartTime)) || Date.parse(task.scheduledStartTime) <= Date.now()) throw new MetaApiError('开始时间必须晚于当前时间，请重新生成预览');
  const pages = await operations.listPages(config);
  if (!pages.some(page => page.id === context.targetPageId && page.tasks.includes('ADVERTISE'))) throw new MetaApiError('当前授权主体没有目标 Page 的 ADVERTISE 任务权限');
  if (task.createAdConversionLocation === 'website') {
    const pixels = await operations.listCreateAdPixels(context.targetAccountId, config);
    if (!pixels.some(pixel => pixel.id === context.targetPixelId)) throw new MetaApiError('目标 Pixel 不属于目标账户或当前授权无权访问');
  }
  const materials = await readSelectedCreateAdMaterials(operations, context.targetAccountId, context.materials, config);
  for (const material of materials) {
    if (material.kind !== 'image') continue;
    try {
      validateCreateAdImage(material.width ?? 0, material.height ?? 0, context.format, task);
    } catch (error) {
      throw new MetaApiError(`素材 ${material.name || material.id}：${(error as Error).message}`);
    }
  }
  const images = materials.some(item => item.kind === 'image');
  const videos = materials.some(item => item.kind === 'video');
  return { kind: context.format === 'single' ? materials[0]!.kind : context.format,
    mediaKind: images && videos ? 'mixed' : videos ? 'video' : 'image', materials };
}
function normalize(value: string): string { return value.trim().replace(/^act_/, ''); }
