import type { MetaResponseBody } from './metaApiContracts.js';

export class MetaApiError extends Error {
  readonly code: number;
  readonly status: number;
  readonly subcode: number;

  constructor(message: string, code = 0, status = 0, subcode = 0) {
    super(message);
    this.name = 'MetaApiError';
    this.code = code;
    this.status = status;
    this.subcode = subcode;
  }
}

export function mapMetaApiError(error: unknown): { message: string; manualReview: boolean } {
  if (error instanceof MetaApiError) {
    return { message: error.message, manualReview: isManualReviewError(error) };
  }
  if (error instanceof Error) {
    return { message: mapMetaNetworkErrorMessage(error), manualReview: false };
  }
  return { message: '未知执行错误', manualReview: false };
}

export function formatMetaErrorMessage(error: MetaResponseBody['error'] | undefined, status: number): string {
  if (!error) return `Meta API 请求失败：HTTP ${status}`;
  const parts = [formatMetaErrorLead(error, status)];
  if (error.code !== undefined) parts.push(`code=${error.code}`);
  if (error.error_subcode !== undefined) parts.push(`subcode=${error.error_subcode}`);
  const blameField = formatBlameField(error.error_data?.blame_field_specs);
  if (blameField) parts.push(`field=${blameField}`);
  if (error.fbtrace_id) parts.push(`trace=${error.fbtrace_id}`);
  return parts.join('；');
}

export function mapMetaNetworkErrorMessage(error: Error): string {
  const cause = readErrorCause(error);
  const causeCode = typeof cause?.code === 'string' ? cause.code : '';
  const causeMessage = typeof cause?.message === 'string' ? cause.message : '';
  if (error.message === 'fetch failed' && (causeCode === 'HPE_INVALID_HEADER_TOKEN' || causeMessage.includes('HTTP/1.1 protocol'))) {
    return '代理连接失败：代理返回了无法解析的 HTTP 响应，请检查代理账号密码、代理类型和端口';
  }
  if (error.message !== 'fetch failed') return error.message;
  if (['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'].includes(causeCode)) return '无法连接 Meta API：连接超时，请检查代理是否可用或当前网络能否访问 Facebook';
  if (causeCode === 'ENOTFOUND' || causeCode === 'EAI_AGAIN') return '无法连接 Meta API：域名解析失败，请检查 DNS、代理或网络连接';
  if (causeCode === 'ECONNREFUSED') return '无法连接 Meta API：连接被拒绝，请检查代理地址、端口和代理服务是否已启动';
  if (causeCode === 'ECONNRESET' || causeCode === 'UND_ERR_SOCKET') return '无法连接 Meta API：连接被中途断开，请检查代理稳定性或稍后重试';
  if (causeCode.startsWith('CERT_') || causeCode.includes('TLS') || causeCode.includes('SSL')) return '无法连接 Meta API：HTTPS 安全连接验证失败，请检查代理证书或系统时间';
  return causeMessage
    ? `无法连接 Meta API：${causeMessage}。请检查网络或代理设置后重试`
    : '无法连接 Meta API，请检查网络或代理设置后重试';
}

export function isMetaNetworkErrorMessage(message: string): boolean {
  return message.startsWith('无法连接 Meta API') || message.startsWith('代理连接失败');
}

function formatMetaErrorLead(error: NonNullable<MetaResponseBody['error']>, status: number): string {
  const message = error.error_user_msg ?? error.message ?? `Meta API 请求失败：HTTP ${status}`;
  const permissionMessage = formatAppUserPermissionError(error, message);
  if (permissionMessage) return permissionMessage;
  if (error.code === 190 && error.error_subcode === 463) return `Access Token 已过期，请重新生成 Token 后再执行；${message}`;
  return message;
}

function formatAppUserPermissionError(error: NonNullable<MetaResponseBody['error']>, message: string): string {
  if (error.code !== 200) return '';
  const match = /Cannot call API for app (\d+) on behalf of user (\d+)/i.exec(message);
  if (!match) return '';
  const [, appId, userId] = match;
  return [`Meta API 授权权限不足：当前 Facebook 账号没有被 Meta 应用 ${appId} 允许调用接口，无法查询或复制广告。请重新授权，或将该账号加入应用角色/完成应用上线审核`, `user=${userId}`].join('；');
}

function formatBlameField(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return value.flat(Number.POSITIVE_INFINITY).filter((item): item is string => typeof item === 'string' && item.length > 0).join('.');
}

function readErrorCause(error: Error): { code?: unknown; message?: unknown } | null {
  const cause = (error as Error & { cause?: unknown }).cause;
  return cause && typeof cause === 'object' ? cause as { code?: unknown; message?: unknown } : null;
}

function isManualReviewError(error: MetaApiError): boolean {
  return error.status === 403 || error.status === 429 || [4, 10, 17, 32, 200, 368].includes(error.code);
}
