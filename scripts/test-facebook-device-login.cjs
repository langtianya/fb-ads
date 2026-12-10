#!/usr/bin/env node

const { existsSync, readFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');

const DEFAULT_API_VERSION = 'v25.0';
const DEFAULT_SCOPES = ['ads_read', 'ads_management'];
const DEFAULT_MAX_WAIT_SECONDS = 480;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  const configPath = resolveConfigPath(options.configPath);
  const config = readJsonFile(configPath);
  const credentials = readMetaAppCredentialsFromConfig(config);
  requireDeviceLoginCredentials(credentials, configPath);

  const scopes = options.scopes.length > 0 ? options.scopes : DEFAULT_SCOPES;
  const apiVersion = options.apiVersion || DEFAULT_API_VERSION;
  const deviceLogin = await requestDeviceLogin({ apiVersion, credentials, scopes });

  console.log('Facebook Device Login 临时测试');
  console.log(`配置文件: ${configPath}`);
  console.log(`打开: ${deviceLogin.verification_uri || 'https://www.facebook.com/device'}`);
  console.log(`输入验证码: ${deviceLogin.user_code}`);
  console.log(`等待授权，最长 ${Math.min(deviceLogin.expires_in || DEFAULT_MAX_WAIT_SECONDS, options.maxWaitSeconds)} 秒...`);

  const shortToken = await pollDeviceLoginStatus({
    apiVersion,
    credentials,
    code: deviceLogin.code,
    intervalSeconds: deviceLogin.interval || 5,
    expiresInSeconds: Math.min(deviceLogin.expires_in || DEFAULT_MAX_WAIT_SECONDS, options.maxWaitSeconds)
  });
  const longTokenResult = await exchangeForLongToken({ apiVersion, credentials, accessToken: shortToken });
  const longAccessToken = requireAccessToken(longTokenResult, 'Meta 未返回长期 Access Token');
  const [permissions, user] = await Promise.all([
    fetchJson(buildGraphUrl(apiVersion, '/me/permissions', { access_token: longAccessToken })),
    fetchJson(buildGraphUrl(apiVersion, '/me', { fields: 'id,name', access_token: longAccessToken }))
  ]);
  const grantedScopes = readGrantedScopes(permissions);
  const missingScopes = scopes.filter((scope) => !grantedScopes.includes(scope));
  const expiresAt = longTokenResult.expires_in
    ? new Date(Date.now() + longTokenResult.expires_in * 1000).toISOString()
    : '';

  console.log('授权成功');
  console.log(`Facebook 用户: ${user.name || ''}${user.id ? ` (${user.id})` : ''}`);
  console.log(`已授权权限: ${grantedScopes.length > 0 ? grantedScopes.join(', ') : '未读取到权限'}`);
  console.log(`缺少权限: ${missingScopes.length > 0 ? missingScopes.join(', ') : '无'}`);
  console.log(`长期 token 到期: ${expiresAt || '未知'}`);
  if (options.printToken) {
    console.log(`ACCESS_TOKEN=${longAccessToken}`);
  } else {
    console.log('Access Token 已获取；默认不打印。需要查看完整 token 时重新运行并加 --print-token。');
  }
}

function parseArgs(args) {
  const options = {
    apiVersion: DEFAULT_API_VERSION,
    configPath: '',
    help: false,
    maxWaitSeconds: DEFAULT_MAX_WAIT_SECONDS,
    printToken: false,
    scopes: []
  };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--print-token') {
      options.printToken = true;
    } else if (arg === '--config') {
      options.configPath = requireNextArg(args, index, arg);
      index += 1;
    } else if (arg === '--api-version') {
      options.apiVersion = requireNextArg(args, index, arg);
      index += 1;
    } else if (arg === '--scopes' || arg === '--scope') {
      options.scopes = requireNextArg(args, index, arg)
        .split(',')
        .map((scope) => scope.trim())
        .filter(Boolean);
      index += 1;
    } else if (arg === '--max-wait-seconds') {
      options.maxWaitSeconds = Number(requireNextArg(args, index, arg));
      if (!Number.isFinite(options.maxWaitSeconds) || options.maxWaitSeconds <= 0) {
        throw new Error('--max-wait-seconds 必须是正数');
      }
      index += 1;
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }
  return options;
}

function requireNextArg(args, index, name) {
  const value = args[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`${name} 缺少参数值`);
  }
  return value;
}

function printHelp() {
  console.log(`用法:
  node scripts/test-facebook-device-login.cjs [选项]

选项:
  --config <path>             指定 fb-ads.local.json 路径
  --api-version <version>     默认 v25.0
  --scopes <a,b>              默认 ads_read,ads_management
  --max-wait-seconds <n>      默认 480
  --print-token               成功后打印完整 Access Token
  -h, --help                  显示帮助

配置要求:
  fb-ads.local.json 需要包含 metaApp.appId、metaApp.appSecret、metaApp.clientToken`);
}

function resolveConfigPath(configPath) {
  if (configPath) {
    return resolve(configPath);
  }

  const candidates = [
    process.env.FB_ADS_LOCAL_CONFIG,
    join(process.cwd(), 'release', 'win-unpacked', 'fb-ads.local.json'),
    join(process.cwd(), 'fb-ads.local.json')
  ].filter(Boolean);
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error('找不到 fb-ads.local.json；请使用 --config 指定配置文件路径');
  }
  return resolve(found);
}

function readJsonFile(filePath) {
  return JSON.parse(stripJsonBom(readFileSync(filePath, 'utf8')));
}

function stripJsonBom(raw) {
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}

function readMetaAppCredentialsFromConfig(config) {
  const metaApp = config && typeof config === 'object' ? config.metaApp : null;
  if (!metaApp || typeof metaApp !== 'object') {
    return { appId: '', appSecret: '', clientToken: '' };
  }
  return {
    appId: String(metaApp.appId || '').trim(),
    appSecret: String(metaApp.appSecret || '').trim(),
    clientToken: String(metaApp.clientToken || '').trim()
  };
}

function requireDeviceLoginCredentials(credentials, configPath) {
  if (!/^\d+$/.test(credentials.appId)) {
    throw new Error(`配置文件 ${configPath} 缺少有效的 metaApp.appId`);
  }
  if (!credentials.appSecret) {
    throw new Error(`配置文件 ${configPath} 缺少 metaApp.appSecret`);
  }
  if (!credentials.clientToken) {
    throw new Error(`配置文件 ${configPath} 缺少 metaApp.clientToken（Meta 后台 Settings > Advanced > Client Token）`);
  }
}

function createClientAccessToken(credentials) {
  return `${credentials.appId}|${credentials.clientToken}`;
}

function buildDeviceLoginRequest({ apiVersion, credentials, scopes }) {
  return buildPostFormRequest(apiVersion, '/device/login', {
    access_token: createClientAccessToken(credentials),
    scope: scopes.join(',')
  });
}

function buildDeviceLoginStatusRequest({ apiVersion, credentials, code }) {
  return buildPostFormRequest(apiVersion, '/device/login_status', {
    access_token: createClientAccessToken(credentials),
    code
  });
}

function buildPostFormRequest(apiVersion, path, params) {
  return {
    method: 'POST',
    url: `https://graph.facebook.com/${normalizeApiVersion(apiVersion)}${path}`,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString()
  };
}

async function requestDeviceLogin({ apiVersion, credentials, scopes }) {
  const response = await fetchJsonRequest(buildDeviceLoginRequest({ apiVersion, credentials, scopes }));
  if (!response.code || !response.user_code) {
    throw new Error('Meta 未返回 device code 或 user code');
  }
  return response;
}

async function pollDeviceLoginStatus({ apiVersion, credentials, code, intervalSeconds, expiresInSeconds }) {
  const deadline = Date.now() + expiresInSeconds * 1000;
  let intervalMs = Math.max(intervalSeconds, 1) * 1000;
  while (Date.now() < deadline) {
    await sleep(intervalMs);
    try {
      const response = await fetchJsonRequest(buildDeviceLoginStatusRequest({ apiVersion, credentials, code }));
      return requireAccessToken(response, 'Meta 未返回短期 Access Token');
    } catch (error) {
      const message = readErrorMessage(error);
      if (isSlowDownDeviceLoginError(message)) {
        intervalMs += 5000;
        continue;
      }
      if (isPendingDeviceLoginError(message)) {
        continue;
      }
      throw error;
    }
  }
  throw new Error('等待 Facebook Device Login 授权超时');
}

async function exchangeForLongToken({ apiVersion, credentials, accessToken }) {
  return fetchJson(buildGraphUrl(apiVersion, '/oauth/access_token', {
    grant_type: 'fb_exchange_token',
    client_id: credentials.appId,
    client_secret: credentials.appSecret,
    fb_exchange_token: accessToken
  }));
}

function buildGraphUrl(apiVersion, path, params) {
  const url = new URL(`https://graph.facebook.com/${normalizeApiVersion(apiVersion)}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

async function fetchJsonRequest(request) {
  const response = await fetch(request.url, {
    method: request.method,
    headers: request.headers,
    body: request.body
  });
  return readJsonResponse(response);
}

async function fetchJson(url) {
  const response = await fetch(url);
  return readJsonResponse(response);
}

async function readJsonResponse(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.error) {
    throw new Error(formatMetaError(body.error, response.status));
  }
  return body;
}

function requireAccessToken(response, fallback) {
  if (!response.access_token) {
    throw new Error(fallback);
  }
  return response.access_token;
}

function readGrantedScopes(response) {
  return (response.data || [])
    .filter((permission) => permission.status === 'granted' && permission.permission)
    .map((permission) => permission.permission);
}

function normalizeApiVersion(apiVersion) {
  const trimmed = String(apiVersion || DEFAULT_API_VERSION).trim();
  return trimmed.startsWith('v') ? trimmed : `v${trimmed}`;
}

function formatMetaError(error, status) {
  const parts = [
    redactSensitiveText(error && error.message ? error.message : `Meta 请求失败（HTTP ${status}）`),
    error && error.code ? `code ${error.code}` : '',
    error && error.error_subcode ? `subcode ${error.error_subcode}` : ''
  ].filter(Boolean);
  return parts.join('；');
}

function isPendingDeviceLoginError(message) {
  return /pending|not authorized|not been authorized|authorization.*wait|authorization/i.test(message);
}

function isSlowDownDeviceLoginError(message) {
  return /slow_down|slow down|too many/i.test(message);
}

function readErrorMessage(error) {
  return error instanceof Error && error.message ? error.message : '未知错误';
}

function redactSensitiveText(text) {
  return String(text).replace(
    /\b(access_token|appsecret_proof|client_secret|code|fb_exchange_token|signed_request|token)=([^&\s;]+)/gi,
    '$1=<redacted>'
  );
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`失败: ${redactSensitiveText(readErrorMessage(error))}`);
    process.exitCode = 1;
  });
}

module.exports = {
  buildDeviceLoginRequest,
  buildDeviceLoginStatusRequest,
  createClientAccessToken,
  readMetaAppCredentialsFromConfig
};
