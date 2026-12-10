import type { AutomationConfig, CustomMetaApiRequest } from '../../../../shared/types.js';
import { parseCustomMetaApiRequest } from '../../../customMetaApiRequestValidation.js';
import type { MetaGraphGatewayLike } from '../metaGraphGateway.js';
import type { MetaRequest, MetaResponseBody } from '../metaApiContracts.js';

export class MetaGraphDebugService {
  constructor(private readonly gateway: MetaGraphGatewayLike) {}

  sendCustomRequest(request: CustomMetaApiRequest, config: AutomationConfig): Promise<MetaResponseBody> {
    return this.gateway.request(buildCustomMetaApiRequest(request, config), config);
  }
}

export function buildCustomMetaApiRequest(request: CustomMetaApiRequest, config: AutomationConfig): MetaRequest {
  const validatedRequest = parseCustomMetaApiRequest(request);
  const input = validatedRequest.url.trim();
  if (!input) throw new Error('请输入 Meta Graph API URL');
  let url: URL;
  if (/^https?:\/\//i.test(input)) {
    try { url = new URL(input); } catch { throw new Error('Meta Graph API URL 格式无效'); }
    if (url.protocol !== 'https:' || url.hostname !== 'graph.facebook.com' || url.port || url.username || url.password) {
      throw new Error('只允许访问 https://graph.facebook.com');
    }
  } else {
    if (!input.startsWith('/')) throw new Error('请输入以 / 开头的路径或完整 Meta Graph API URL');
    const version = config.apiVersion.trim();
    const apiVersion = version.startsWith('v') ? version : `v${version}`;
    const path = /^\/v\d+\.\d+(?:\/|$)/i.test(input) ? input : `/${apiVersion}${input}`;
    try { url = new URL(path, 'https://graph.facebook.com'); } catch { throw new Error('Meta Graph API URL 格式无效'); }
  }
  const payload: Record<string, unknown> = {};
  url.searchParams.forEach((value, key) => { payload[key] = value; });
  delete payload.access_token;
  url.search = '';
  url.hash = '';
  return { method: validatedRequest.method, url: url.toString(), payload };
}
