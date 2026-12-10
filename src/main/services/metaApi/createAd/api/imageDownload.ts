import { ProxyAgent } from 'undici';
import type { AutomationConfig } from '../../../../../shared/types.js';
import { buildProxyUri, normalizeProxyConfig } from '../../../proxyConfig.js';
import { MetaApiError } from '../../metaApiErrors.js';

export type AdImageDownloader = (url: string, config: AutomationConfig) => Promise<Buffer>;

/** CDN reads carry no access token and never persist image bytes. */
export const downloadAdImage: AdImageDownloader = async (value, config) => {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password
    || !['fbcdn.net', 'facebook.com', 'fbsbx.com'].some(domain => url.hostname === domain || url.hostname.endsWith(`.${domain}`))) {
    throw new MetaApiError('图片下载地址不是受支持的 Meta HTTPS 地址，已停止上传');
  }
  const proxy = normalizeProxyConfig(config.proxy);
  if (proxy?.type === 'socks5') throw new MetaApiError('图片核验暂不支持 SOCKS5 代理，请使用 HTTP 或 HTTPS 代理');
  const dispatcher = proxy ? new ProxyAgent(buildProxyUri(proxy)) : undefined;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const init: RequestInit & { dispatcher?: unknown } = {
          method: 'GET', redirect: 'error', signal: AbortSignal.timeout(30_000), dispatcher
        };
        console.info(`GET ${url.origin}/[image] Token: none`);
        const response = await fetch(url, init);
        console.info(`GET ${url.origin}/[image] Token: none Status: ${response.status}`);
        if (!response.ok || !response.body) {
          await response.body?.cancel();
          throw new MetaApiError(`账户图片下载失败（HTTP ${response.status}），已停止上传`);
        }
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let size = 0;
        try {
          while (true) {
            const item = await reader.read();
            if (item.done) break;
            size += item.value.byteLength;
            if (size > 30 * 1024 * 1024) throw new MetaApiError('账户图片超过 30 MB，无法完成核验，已停止上传');
            chunks.push(item.value);
          }
        } finally { await reader.cancel(); }
        if (!size) throw new MetaApiError('账户图片内容为空，已停止上传');
        return Buffer.concat(chunks);
      } catch (error) {
        if (error instanceof MetaApiError) throw error;
        console.info(`GET ${url.origin}/[image] Token: none Status: network-error`);
        if (attempt === 2) throw new MetaApiError('账户图片下载网络错误，无法完成重复检查，已停止上传');
        await new Promise(resolve => setTimeout(resolve, 5_000));
      }
    }
    throw new MetaApiError('无法完成图片核验');
  } finally { await dispatcher?.close(); }
};
