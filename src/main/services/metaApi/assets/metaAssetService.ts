import type {
  AdAccountOption, AutomationConfig, BusinessAdAccount, BusinessAdAccountRelationship,
  BusinessPortfolio, FacebookPermission, FacebookPageAsset, FacebookPageDetails,
  CreateAdPagePermissionIssue, MetaPixelAsset, SourceObjectOption, SourceType
} from '../../../../shared/types.js';
import { createAdAccountIds, configForCreateAdAccount } from '../../../../shared/createAdAccounts.js';
import type { MetaGraphGatewayLike } from '../metaGraphGateway.js';
import { MetaApiError } from '../metaApiErrors.js';
import type { MetaRequest, MetaResponseBody } from '../metaApiContracts.js';
import type { MetaAdAccountProbe, MetaSourceProbe } from '../metaApiDomainTypes.js';
import { listMetaPages } from '../graphPagination.js';
import type { MetaSourceCreative } from '../copy/standard/metaNonOriginalPostCreative.js';

interface BusinessRecord { id?: string; name?: string; verification_status?: string }
interface BusinessAccountRecord { id?: string; name?: string; account_status?: number | string }
interface PageRecord { id?: string; name?: string; tasks?: unknown; access_token?: string }
interface PageDetailsRecord extends MetaResponseBody { name?: string; category?: string; picture?: { data?: { url?: string } }; link?: string }
interface ScheduleAd { configured_status?: string; effective_status?: string; creative?: MetaSourceCreative }
type ObjectEdge = 'campaigns' | 'adsets' | 'ads';

export class MetaAssetService {
  constructor(private readonly gateway: MetaGraphGatewayLike) {}

  probeAccount(config: AutomationConfig): Promise<MetaAdAccountProbe> { return this.gateway.request<MetaAdAccountProbe>(accountProbeRequest(config), config); }
  probeSource(config: AutomationConfig): Promise<MetaSourceProbe> { return this.gateway.request<MetaSourceProbe>(sourceProbeRequest(config), config); }
  listAdAccounts(config: AutomationConfig): Promise<AdAccountOption[]> { return this.list(adAccountsRequest(), '广告账户列表', config); }

  async getAdAccountAssetSummary(accountId: string, config: AutomationConfig): Promise<AdAccountOption> {
    const campaignNames = await this.objectNames(accountId, 'campaigns', config);
    const adsetNames = await this.objectNames(accountId, 'adsets', config);
    const adNames = await this.objectNames(accountId, 'ads', config);
    return { id: accountId, name: '', campaignCount: campaignNames.length, campaignNames, adsetCount: adsetNames.length, adsetNames, adCount: adNames.length, adNames };
  }

  async listBusinesses(config: AutomationConfig): Promise<BusinessPortfolio[]> {
    const records = await this.list<BusinessRecord>(buildMetaBusinessesRequest(config), 'Business 列表', config);
    const result: BusinessPortfolio[] = [];
    for (const row of records) {
      const id = row.id?.trim(); if (!id) continue;
      result.push({ id, name: row.name?.trim() || id, verificationStatus: row.verification_status?.trim() || null, adAccounts: [...await this.businessAccounts(id, 'owned', config), ...await this.businessAccounts(id, 'client', config)] });
    }
    return result;
  }

  async listPermissions(config: AutomationConfig): Promise<FacebookPermission[]> {
    const rows = await this.list<Partial<FacebookPermission>>(buildMetaPermissionsRequest(config), '权限列表', config);
    return rows.flatMap((row) => row.permission?.trim() && row.status?.trim() ? [{ permission: row.permission.trim(), status: row.status.trim() }] : []);
  }

  async listPages(config: AutomationConfig): Promise<FacebookPageAsset[]> {
    const rows = await this.list<PageRecord>(buildMetaPagesRequest(config), 'Page 列表', config);
    return rows.flatMap((row) => row.id?.trim() ? [{ id: row.id.trim(), name: row.name?.trim() || row.id.trim(), tasks: normalizeTasks(row.tasks) }] : []);
  }

  async validateCreateAdPagePermissions(config: AutomationConfig): Promise<CreateAdPagePermissionIssue[]> {
    const pages = await this.listPages(config);
    const byId = new Map(pages.map((page) => [page.id, page]));
    return createAdAccountIds(config).flatMap((accountId) => {
      const pageId = configForCreateAdAccount(config, accountId).createAdApi.targetPageId.trim();
      if (!pageId) return [{ accountId, pageId, message: `${accountId}：请先选择目标 Page` }];
      const page = byId.get(pageId);
      if (page?.tasks.includes('ADVERTISE')) return [];
      return [{
        accountId,
        pageId,
        message: `${accountId}：当前授权主体没有 Page ${pageId} 的 ADVERTISE 任务权限`
      }];
    });
  }

  async listCreateAdPixels(accountId: string, config: AutomationConfig): Promise<MetaPixelAsset[]> {
    const id = accountId.trim(); if (!id) throw new MetaApiError('目标广告账户 ID 不能为空');
    const rows = await this.list<{ id?: string; name?: string }>(request('GET', `${id}/adspixels`, 'id,name', 200), `广告账户 ${id} Pixel 列表`, config);
    return rows.flatMap((row) => row.id?.trim() ? [{ id: row.id.trim(), name: row.name?.trim() || row.id.trim() }] : []);
  }

  async getPageDetails(config: AutomationConfig, requestedPageId: string): Promise<FacebookPageDetails> {
    const pageId = requestedPageId.trim(); if (!pageId) throw new MetaApiError('Page ID 不能为空');
    const pages = await this.list<PageRecord>(buildMetaPageAccessTokensRequest(config), 'Page Access Token 列表', config);
    const page = pages.find((row) => row.id?.trim() === pageId);
    if (!page) throw new MetaApiError(`当前授权用户无法访问 Page ${pageId}，请重新加载 Page 列表并确认主页权限`, 200);
    const token = page.access_token?.trim(); if (!token) throw new MetaApiError(`Page ${pageId} 未返回 Page Access Token，请重新授权 pages_show_list 和 pages_read_engagement`, 200);
    const row = await this.gateway.request<PageDetailsRecord>(buildMetaPageDetailsRequest(pageId, token, config), config);
    const id = row.id?.trim(); if (!id) throw new MetaApiError(`Meta API 未返回 Page ${pageId} 的完整资料`);
    return { id, name: row.name?.trim() || id, category: row.category?.trim() || null, pictureUrl: row.picture?.data?.url?.trim() || null, link: row.link?.trim() || null };
  }

  listSourceObjects(accountId: string, sourceType: SourceType, config: AutomationConfig): Promise<SourceObjectOption[]> {
    const common = ['id','name','status','effective_status','configured_status','account_id'];
    const fields = sourceType === 'adset' ? [...common,'campaign_id','daily_budget','start_time'] : [...common,'objective','start_time'];
    return this.list(request('GET', `${accountId}/${sourceType === 'adset' ? 'adsets' : 'campaigns'}`, fields.join(','), 100), '源对象列表', config);
  }

  async getCopySourcePages(sourceId: string, config: AutomationConfig): Promise<{ pages: Array<{ id: string; name: string }>; unresolvedAds: number }> {
    const ads = await this.scheduleAds(sourceId, config);
    const ids = Object.keys(countByPage(ads));
    const pages: Array<{ id: string; name: string }> = [];
    for (const id of ids) {
      // Page ID remains useful when this token cannot read the Page name.
      let name = '';
      try { name = (await this.gateway.get<{ id?: string; name?: string }>(id, 'id,name', config)).name ?? ''; }
      catch { /* Do not discard the identified Page on a name lookup failure. */ }
      pages.push({ id, name });
    }
    return { pages, unresolvedAds: countMissingPage(ads) };
  }

  private list<T>(initial: MetaRequest, label: string, config: AutomationConfig): Promise<T[]> { return listMetaPages(this.gateway, initial, label, config); }
  private async objectNames(id: string, edge: ObjectEdge, config: AutomationConfig): Promise<string[]> { const rows = await this.list<{id?:string;name?:string}>(request('GET', `${id}/${edge}`, 'id,name', 100), `广告账户 ${id} ${edge}`, config); return rows.map((x) => x.name?.trim() || x.id?.trim() || '').filter(Boolean); }
  private businessAccounts(id: string, relationship: BusinessAdAccountRelationship, config: AutomationConfig): Promise<BusinessAdAccount[]> { const edge = relationship === 'owned' ? 'owned_ad_accounts' : 'client_ad_accounts'; return this.list<BusinessAccountRecord>(buildMetaBusinessAdAccountsRequest(id, edge, config), `Business ${id} ${relationship === 'owned' ? 'Owned' : 'Client'} 广告账户`, config).then((rows) => rows.flatMap((row) => row.id?.trim() ? [{ id: row.id.trim(), name: row.name?.trim() || row.id.trim(), accountStatus: normalizeStatus(row.account_status), relationship }] : [])); }
  private scheduleAds(id: string, config: AutomationConfig): Promise<ScheduleAd[]> { return this.list(request('GET', `${id}/ads`, 'id,configured_status,effective_status,creative{object_story_id,effective_object_story_id,object_story_spec}', 200), `对象 ${id} 广告列表`, config); }
}

export function accountProbeRequest(config: AutomationConfig): MetaRequest { return request('GET', config.accountId, 'id,name,account_status,currency,timezone_name'); }
export function adAccountsRequest(): MetaRequest { return request('GET', 'me/adaccounts', 'id,name,account_status,currency,timezone_name', 100); }
export function sourceProbeRequest(config: AutomationConfig): MetaRequest { const common=['id','name','status','effective_status','configured_status','account_id']; return request('GET', config.sourceId, (config.sourceType === 'adset' ? [...common,'campaign_id','daily_budget','start_time'] : [...common,'objective','daily_budget','start_time']).join(',')); }
export function buildMetaBusinessesRequest(_config: AutomationConfig): MetaRequest { return request('GET', 'me/businesses', 'id,name,verification_status', 100); }
export function buildMetaPermissionsRequest(_config: AutomationConfig): MetaRequest { return request('GET', 'me/permissions', '', 100); }
export function buildMetaPagesRequest(_config: AutomationConfig): MetaRequest { return request('GET', 'me/accounts', 'id,name,tasks', 100); }
export function buildMetaPageAccessTokensRequest(_config: AutomationConfig): MetaRequest { return request('GET', 'me/accounts', 'id,name,tasks,access_token', 100); }
export function buildMetaPageDetailsRequest(pageId: string, pageAccessToken: string, _config: AutomationConfig): MetaRequest { return { method: 'GET', url: encodeURIComponent(pageId.trim()), payload: { fields: 'id,name,category,picture{url},link', access_token: pageAccessToken } }; }
export function buildMetaBusinessAdAccountsRequest(businessId: string, edge: 'owned_ad_accounts'|'client_ad_accounts', _config: AutomationConfig): MetaRequest { return request('GET', `${businessId}/${edge}`, 'id,name,account_status', 100); }
function request(method: 'GET'|'POST', url: string, fields = '', limit?: number): MetaRequest { return { method, url, payload: { ...(fields ? { fields } : {}), ...(limit ? { limit: String(limit) } : {}) } }; }
function normalizeTasks(value: unknown): string[] { return Array.isArray(value) ? value.filter((x):x is string => typeof x === 'string').map((x)=>x.trim()).filter(Boolean) : []; }
function normalizeStatus(value: number|string|undefined): number|null { if (value === undefined || value === '') return null; const n=Number(value); return Number.isFinite(n)?n:null; }
function pageId(ad: ScheduleAd): string { const spec=ad.creative?.object_story_spec?.page_id; if(typeof spec==='string'&&spec.trim()) return spec.trim(); return (ad.creative?.effective_object_story_id ?? ad.creative?.object_story_id ?? '').split('_')[0] ?? ''; }
function countByPage(ads: ScheduleAd[]): Record<string,number> { const result:Record<string,number>={}; for(const ad of ads){const id=pageId(ad);if(id)result[id]=(result[id]??0)+1;}return result; }
function countMissingPage(ads: ScheduleAd[]): number { return ads.filter((ad)=>!pageId(ad)).length; }
