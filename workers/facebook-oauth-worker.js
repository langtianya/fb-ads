// Facebook 网页登录授权 Cloudflare Worker。
//
// 作用：
// 1. 桌面软件打开 /facebook/oauth/start，Worker 跳转到 Facebook 登录授权页。
// 2. Facebook 登录成功后回调 /facebook/oauth/callback。
// 3. Worker 只把一次性 authorization code 转发给本机，不交换、不读取也不保存 Access Token。
// 4. 本机使用 App Secret 换取 Token、校验权限并读取用户信息。
//
// 软件会从本地 fb-ads.local.json 读取 Worker 根地址。
//
// Meta 后台的 OAuth 回调地址填写：
// <Worker 根地址>/facebook/oauth/callback
//
// Meta 后台的用户数据删除说明网址填写：
// <Worker 根地址>/data-deletion.html
//
// Meta Access Verification 里的 Website 可以填写：
// <Worker 根地址>/
//
// Cloudflare 变量：
// META_APP_ID     = Meta App ID
const DEFAULT_API_VERSION = 'v25.0';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders() });
    }

    try {
      // 公开官网页：Meta Access Verification 的 Website 可以填写 Worker 根地址。
      if (url.pathname === '/' || url.pathname === '/index.html') {
        return homePageResponse(url);
      }

      // 隐私政策页：Meta 后台的“隐私政策网址”可以填写这个地址，默认英文。
      if (url.pathname === '/privacy.html') {
        return privacyPolicyResponse(PRIVACY_POLICY_EN_HTML);
      }

      if (isChinesePrivacyPath(url.pathname)) {
        return privacyPolicyResponse(PRIVACY_POLICY_ZH_CN_HTML);
      }

      // 用户数据删除说明页：Meta 后台的“数据删除说明网址”可以填写这个地址。
      if (url.pathname === '/data-deletion.html') {
        return dataDeletionResponse();
      }

      // 开始授权：软件会打开这个地址。
      if (url.pathname === '/facebook/oauth/start') {
        return startAuthorization(url, env);
      }

      // Facebook 回调：Meta 登录成功后会把 code 发到这里。
      if (url.pathname === '/facebook/oauth/callback') {
        return finishAuthorization(url);
      }

      // 授权结束页：未提供本机回调时，软件可从 URL fragment 读取一次性 code。
      if (url.pathname === '/facebook/oauth/done') {
        return htmlResponse('Facebook 授权 code 已中转。如果软件没有自动收到结果，请回到软件重新生成授权链接。');
      }

      // 直接打开 Worker 根地址时会走到这里，这是正常的。
      return jsonResponse({ error: 'not_found', path: url.pathname }, 404);
    } catch (error) {
      return jsonResponse({ error: readErrorMessage(error) }, 500);
    }
  }
};

function startAuthorization(url, env) {
  requireAppId(env);

  // state 会带回桌面软件，用来确认这次回调属于当前授权窗口。
  const apiVersion = normalizeApiVersion(url.searchParams.get('api_version') || DEFAULT_API_VERSION);
  const appState = url.searchParams.get('state') || crypto.randomUUID();
  const scope = url.searchParams.get('scope')?.trim() || '';
  if (!scope) {
    throw new Error('scope is required');
  }
  const desktopRedirectUri = readDesktopRedirectUri(url.searchParams.get('desktop_redirect_uri'))?.toString() || '';

  // 这个地址必须和 Meta Developers 里配置的 "Valid OAuth Redirect URIs" 完全一致。
  const callbackUrl = new URL('/facebook/oauth/callback', url.origin);

  const facebookUrl = new URL(`https://www.facebook.com/${apiVersion}/dialog/oauth`);
  facebookUrl.searchParams.set('client_id', env.META_APP_ID);
  facebookUrl.searchParams.set('redirect_uri', callbackUrl.toString());
  facebookUrl.searchParams.set('scope', scope);
  facebookUrl.searchParams.set('response_type', 'code');
  facebookUrl.searchParams.set('auth_type', 'rerequest');
  facebookUrl.searchParams.set('state', encodeState({ appState, desktopRedirectUri }));
  return Response.redirect(facebookUrl.toString(), 302);
}

function finishAuthorization(url) {
  // Worker 只中转一次性 code；Token 交换和权限校验全部由本机完成。
  const statePayload = decodeState(url.searchParams.get('state') || '');
  const doneUrl = new URL('/facebook/oauth/done', url.origin);
  const redirectResult = (params) => Response.redirect(
    buildAuthorizationResultUrl(doneUrl, statePayload.desktopRedirectUri || '', params).toString(),
    302
  );

  if (!statePayload.appState) {
    return htmlResponse('Facebook authorization state is invalid. Return to the desktop app and generate a new link.');
  }

  const code = url.searchParams.get('code');
  if (!code) {
    return redirectResult({
      state: statePayload.appState || '',
      success: '0',
      error: url.searchParams.get('error_description') || url.searchParams.get('error') || 'Facebook did not return an authorization code'
    });
  }

  return redirectResult({
    state: statePayload.appState,
    code
  });
}

function normalizeApiVersion(apiVersion) {
  const value = String(apiVersion || '').trim();
  return value ? (value.startsWith('v') ? value : `v${value}`) : DEFAULT_API_VERSION;
}

function buildAuthorizationResultUrl(doneUrl, desktopRedirectUri, params) {
  const desktopUrl = readDesktopRedirectUri(desktopRedirectUri);
  if (desktopUrl) {
    desktopUrl.search = encodeHash(params);
    desktopUrl.hash = '';
    return desktopUrl;
  }

  doneUrl.hash = encodeHash(params);
  return doneUrl;
}

function readDesktopRedirectUri(value) {
  try {
    const url = new URL(String(value || '').trim());
    const allowedHost = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
    if (url.protocol === 'http:' && allowedHost && url.pathname === '/facebook/oauth/complete') {
      return url;
    }
  } catch {
    // Ignore invalid optional desktop redirect URLs.
  }
  return null;
}

function encodeState(value) {
  return base64UrlEncode(JSON.stringify(value));
}

function decodeState(value) {
  try {
    return JSON.parse(base64UrlDecode(value));
  } catch {
    return {};
  }
}

function encodeHash(params) {
  const hash = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) {
      hash.set(key, value);
    }
  }
  return hash.toString();
}

function base64UrlEncode(value) {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return atob(padded);
}

function requireAppId(env) {
  if (!env.META_APP_ID) {
    throw new Error('META_APP_ID is required');
  }
}

function readErrorMessage(error) {
  return error instanceof Error && error.message ? redactSensitiveText(error.message) : 'unknown error';
}

function redactSensitiveText(text) {
  return text.replace(
    /\b(access_token|client_secret|code|fb_exchange_token)=([^&\s;]+)/gi,
    '$1=<redacted>'
  );
}

function isChinesePrivacyPath(pathname) {
  return [
    '/privacy-zh.html'
  ].includes(pathname);
}

function privacyPolicyResponse(html) {
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}

function homePageResponse(url) {
  const html = url.searchParams.get('lang') === 'zh-CN'
    ? HOME_PAGE_ZH_CN_HTML
    : HOME_PAGE_EN_HTML;
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}

function dataDeletionResponse() {
  return new Response(DATA_DELETION_HTML, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}

function htmlResponse(message) {
  return new Response(`<!doctype html><meta charset="utf-8"><p>${escapeHtml(message)}</p>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders()
    }
  });
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

const HOME_PAGE_EN_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Meta Advertising Management Desktop Tool - 衢州欢沐贸易有限公司</title>
  <style>
    :root {
      color-scheme: light;
      --ink: #14213d;
      --muted: #5f6b7a;
      --line: #d9e2ec;
      --panel: #ffffff;
      --soft: #f4f8fb;
      --blue: #1d4ed8;
      --green: #0f766e;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      background: var(--soft);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
      line-height: 1.7;
    }

    header,
    section,
    footer {
      padding: 42px 20px;
    }

    .wrap {
      max-width: 1040px;
      margin: 0 auto;
    }

    header {
      background: #ffffff;
      border-bottom: 1px solid var(--line);
    }

    nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 46px;
    }

    .brand {
      font-weight: 700;
      letter-spacing: 0;
    }

    .links {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      font-size: 14px;
    }

    a {
      color: var(--blue);
      text-decoration: none;
    }

    a:hover {
      text-decoration: underline;
    }

    h1 {
      max-width: 780px;
      margin: 0;
      font-size: 40px;
      line-height: 1.25;
      letter-spacing: 0;
    }

    .lead {
      max-width: 760px;
      margin: 18px 0 0;
      color: var(--muted);
      font-size: 18px;
    }

    .proof {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      margin-top: 34px;
    }

    .proof div,
    .panel {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 18px;
    }

    .proof strong {
      display: block;
      color: var(--green);
      font-size: 18px;
    }

    h2 {
      margin: 0 0 14px;
      font-size: 24px;
      line-height: 1.35;
      letter-spacing: 0;
    }

    p {
      margin: 10px 0;
    }

    ul {
      margin: 12px 0 0;
      padding-left: 22px;
    }

    li {
      margin: 7px 0;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }

    .muted {
      color: var(--muted);
    }

    footer {
      border-top: 1px solid var(--line);
      color: var(--muted);
      font-size: 14px;
    }

    @media (max-width: 760px) {
      nav,
      .proof,
      .grid {
        grid-template-columns: 1fr;
      }

      nav {
        align-items: flex-start;
        flex-direction: column;
      }

      h1 {
        font-size: 30px;
      }
    }
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <nav>
        <div class="brand">衢州欢沐贸易有限公司</div>
        <div class="links">
          <a href="/privacy.html">Privacy Policy</a>
          <a href="/data-deletion.html">Data Deletion Instructions</a>
          <a href="mailto:Wencyp4084@outlook.fr">Contact Us</a>
          <a href="/?lang=zh-CN" lang="zh-CN">中文</a>
        </div>
      </nav>

      <h1>Meta Advertising Management Desktop Tool</h1>
      <p class="lead">We provide a locally run advertising management client that helps authorized users connect their Facebook accounts and view or manage the Business Portfolios, ad accounts, Pages, Campaigns, Ad Sets, and Ads they are permitted to access.</p>

      <div class="proof" aria-label="Service overview">
        <div>
          <strong>User Authorization</strong>
          Uses Facebook OAuth to obtain the user's explicit authorization.
        </div>
        <div>
          <strong>Local Desktop Tool</strong>
          Primarily runs and stores configuration on the user's own computer.
        </div>
        <div>
          <strong>Advertising Management</strong>
          New advertising objects are paused by default so users can review them before delivery.
        </div>
      </div>
    </div>
  </header>

  <section>
    <div class="wrap grid">
      <div class="panel">
        <h2>Services</h2>
        <ul>
          <li>Connect Facebook/Meta accounts authorized by the user.</li>
          <li>Read Business Portfolios and ad accounts accessible to the user.</li>
          <li>Read information about Pages, Campaigns, Ad Sets, Ads, and ad creatives.</li>
          <li>Create or copy advertising objects based on explicit user actions, with new objects paused by default.</li>
        </ul>
      </div>

      <div class="panel">
        <h2>How We Use Meta Data</h2>
        <p>We call the Meta Graph API and Marketing API only within the scope authorized by the user and in response to the user's actions. The data is used for account connection, asset selection, advertising queries, advertising copies, and execution results.</p>
        <p>We do not sell customer data, disclose it to unrelated third parties, or use it for our own advertising targeting or user profiling.</p>
      </div>
    </div>
  </section>

  <section>
    <div class="wrap grid">
      <div class="panel">
        <h2>Company Information</h2>
        <p><strong>Legal company name:</strong> 衢州欢沐贸易有限公司</p>
        <p><strong>Service type:</strong> Local desktop advertising management tool</p>
        <p><strong>Contact email:</strong> <a href="mailto:Wencyp4084@outlook.fr">Wencyp4084@outlook.fr</a></p>
      </div>

      <div class="panel">
        <h2>Compliance Links</h2>
        <p><a href="/privacy.html">Privacy Policy</a></p>
        <p><a href="/data-deletion.html">User Data Deletion Instructions</a></p>
        <p class="muted">This page may be used as the Website URL for Meta Access Verification.</p>
      </div>
    </div>
  </section>

  <footer>
    <div class="wrap">© 2026 衢州欢沐贸易有限公司. All rights reserved.</div>
  </footer>
</body>
</html>`;

const HOME_PAGE_ZH_CN_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Meta广告管理桌面工具 - 衢州欢沐贸易有限公司</title>
  <style>
    :root {
      color-scheme: light;
      --ink: #14213d;
      --muted: #5f6b7a;
      --line: #d9e2ec;
      --panel: #ffffff;
      --soft: #f4f8fb;
      --blue: #1d4ed8;
      --green: #0f766e;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      background: var(--soft);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
      line-height: 1.7;
    }

    header,
    section,
    footer {
      padding: 42px 20px;
    }

    .wrap {
      max-width: 1040px;
      margin: 0 auto;
    }

    header {
      background: #ffffff;
      border-bottom: 1px solid var(--line);
    }

    nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 46px;
    }

    .brand {
      font-weight: 700;
      letter-spacing: 0;
    }

    .links {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      font-size: 14px;
    }

    a {
      color: var(--blue);
      text-decoration: none;
    }

    a:hover {
      text-decoration: underline;
    }

    h1 {
      max-width: 780px;
      margin: 0;
      font-size: 40px;
      line-height: 1.25;
      letter-spacing: 0;
    }

    .lead {
      max-width: 760px;
      margin: 18px 0 0;
      color: var(--muted);
      font-size: 18px;
    }

    .proof {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      margin-top: 34px;
    }

    .proof div,
    .panel {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 18px;
    }

    .proof strong {
      display: block;
      color: var(--green);
      font-size: 18px;
    }

    h2 {
      margin: 0 0 14px;
      font-size: 24px;
      line-height: 1.35;
      letter-spacing: 0;
    }

    p {
      margin: 10px 0;
    }

    ul {
      margin: 12px 0 0;
      padding-left: 22px;
    }

    li {
      margin: 7px 0;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }

    .muted {
      color: var(--muted);
    }

    footer {
      border-top: 1px solid var(--line);
      color: var(--muted);
      font-size: 14px;
    }

    @media (max-width: 760px) {
      nav,
      .proof,
      .grid {
        grid-template-columns: 1fr;
      }

      nav {
        align-items: flex-start;
        flex-direction: column;
      }

      h1 {
        font-size: 30px;
      }
    }
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <nav>
        <div class="brand">衢州欢沐贸易有限公司</div>
        <div class="links">
          <a href="/privacy.html">隐私政策</a>
          <a href="/data-deletion.html">数据删除说明</a>
          <a href="mailto:Wencyp4084@outlook.fr">联系我们</a>
          <a href="/" lang="en">English</a>
        </div>
      </nav>

      <h1>Meta广告管理桌面工具</h1>
      <p class="lead">我们提供本地运行的广告管理客户端，帮助获得授权的用户连接 Facebook 账号，查看和管理其有权限的 Business Portfolio、广告账户、主页、广告系列、广告组和广告。</p>

      <div class="proof" aria-label="服务摘要">
        <div>
          <strong>用户授权</strong>
          通过 Facebook OAuth 获取用户明确授权。
        </div>
        <div>
          <strong>本地工具</strong>
          主要在用户自己的电脑中运行和保存配置。
        </div>
        <div>
          <strong>广告管理</strong>
          新建广告对象默认暂停，便于用户确认后投放。
        </div>
      </div>
    </div>
  </header>

  <section>
    <div class="wrap grid">
      <div class="panel">
        <h2>服务内容</h2>
        <ul>
          <li>连接用户授权的 Facebook/Meta 账号。</li>
          <li>读取用户可访问的 Business Portfolio 和广告账户。</li>
          <li>读取主页、广告系列、广告组、广告和广告素材信息。</li>
          <li>根据用户操作创建或复制广告对象，并默认设置为暂停状态。</li>
        </ul>
      </div>

      <div class="panel">
        <h2>Meta数据用途</h2>
        <p>我们仅在用户授权和主动操作范围内调用 Meta Graph API 和 Marketing API。数据用于账号连接、资产选择、广告查询、广告复制和执行结果展示。</p>
        <p>我们不会出售客户数据，不会向无关第三方披露客户数据，也不会将客户数据用于我司自有广告定向或用户画像。</p>
      </div>
    </div>
  </section>

  <section>
    <div class="wrap grid">
      <div class="panel">
        <h2>公司信息</h2>
        <p><strong>公司名称：</strong>衢州欢沐贸易有限公司</p>
        <p><strong>服务类型：</strong>本地桌面广告管理工具</p>
        <p><strong>联系邮箱：</strong><a href="mailto:Wencyp4084@outlook.fr">Wencyp4084@outlook.fr</a></p>
      </div>

      <div class="panel">
        <h2>合规链接</h2>
        <p><a href="/privacy.html">隐私政策</a></p>
        <p><a href="/data-deletion.html">用户数据删除说明</a></p>
        <p class="muted">本页面可作为 Meta Access Verification 中的 Website 链接。</p>
      </div>
    </div>
  </section>

  <footer>
    <div class="wrap">© 2026 衢州欢沐贸易有限公司. All rights reserved.</div>
  </footer>
</body>
</html>`;

const PRIVACY_POLICY_EN_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Facebook Ads Automation Privacy Policy</title>
  <style>
    body {
      margin: 0;
      background: #f6f7f9;
      color: #1f2937;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
      line-height: 1.7;
    }

    main {
      max-width: 880px;
      margin: 0 auto;
      padding: 40px 20px 64px;
    }

    article {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 32px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
    }

    h1 {
      margin: 0 0 8px;
      font-size: 28px;
      line-height: 1.3;
    }

    h2 {
      margin-top: 28px;
      font-size: 20px;
    }

    p {
      margin: 12px 0;
    }

    ul {
      padding-left: 24px;
    }

    li {
      margin: 6px 0;
    }

    .date {
      color: #6b7280;
      margin-bottom: 24px;
    }

    a {
      color: #2563eb;
    }
  </style>
</head>
<body>
  <main>
    <article>
      <h1>Facebook Ads Automation Privacy Policy</h1>
      <p class="date">Effective Date: October 7, 2026</p>
      <p class="date"><a href="/privacy-zh.html">Chinese version</a></p>

      <p>This Privacy Policy applies to “Facebook Ads Automation” (the “App”). The App is provided by Quzhou Huanmu Trading Co., Ltd. and is a Meta/Facebook ad management client that mainly runs on the user’s own computer. It helps authorized users view ad assets they are permitted to access and copy or create ad objects according to their own configuration.</p>
      <p>The App is not a server-side ad delivery platform. We do not operate a server system that continuously receives, aggregates, or stores users’ advertising data. Except for the optional web OAuth relay service, ad queries, copy settings, execution results, and logs are mainly processed and stored on the user’s local computer.</p>

      <h2>1. Meta Permissions and Access Required by the App</h2>
      <p>The App requests only the permissions or access capabilities needed for account identification, asset selection, ad query, and ad copying:</p>
      <ul>
        <li><strong>public_profile:</strong> Used to read the authorized user’s Facebook user ID and name, so the App can show which account is connected and check authorization status.</li>
        <li><strong>pages_show_list:</strong> Used to list Facebook Pages the user is allowed to access, so the user can select or verify the Page assets associated with ads.</li>
        <li><strong>pages_read_engagement:</strong> Used to read profile details for a Facebook Page managed by the user, so the user can verify the Page identity used with ads.</li>
        <li><strong>business_management:</strong> Used to read and verify Business Portfolio, ad account, Page, and related business asset relationships that the user is allowed to access.</li>
        <li><strong>pages_read_engagement:</strong> Used to read necessary Page content and engagement-related information for Pages the user can access, so the App can identify Page posts or original post information used by ad creatives.</li>
        <li><strong>ads_management:</strong> Used to copy, create, or update campaigns, ad sets, ads, ad creatives, and automated rules in the target ad accounts according to the user’s active configuration.</li>
        <li><strong>Marketing API Access Tier:</strong> Used to support calls to Meta Marketing API ad read and ad management endpoints within the access tier granted by Meta.</li>
        <li><strong>Business Asset User Profile Access:</strong> Used to identify the relationship between the authorized user and business assets for permission checks and interface display.</li>
      </ul>
      <p>We do not use these permissions for purposes unrelated to ad copying or ad management, and we do not request email or other personal contact information that is not required for the current App functions. If we add new permissions in the future, we will update this Policy to explain their purposes.</p>

      <h2>2. Information We May Process</h2>
      <p>When the user actively authorizes and uses the App, the App may process the following information:</p>
      <ul>
        <li>Authorization information: Access Token, token expiration time, Facebook user ID, name, granted permissions, and missing permissions.</li>
        <li>Business asset information: IDs, names, and relationships of Business Portfolios, ad accounts, Pages, and other business assets that the user is allowed to access.</li>
        <li>Page information: Facebook Page IDs and names that the user is allowed to access, Page post IDs related to ad creatives, original post information, and necessary engagement information.</li>
        <li>Ad account information: ad account ID, name, account status, currency, time zone, and related business asset relationship.</li>
        <li>Ad object information: IDs, names, status, budget, schedule, target country or region, targeting configuration, creative configuration, Page post IDs, URL parameters, and creative enhancement settings for campaigns, ad sets, ads, and ad creatives.</li>
        <li>User-entered or selected configuration: source object, target ad accounts, Page ID, Pixel ID, copy count, budget, schedule, initial status, proxy settings, authorization mode, and execution mode.</li>
        <li>Local runtime logs: API call results, error messages, task execution time, copy results, retry records, permission warnings, and rate-limit messages.</li>
        <li>Support information: when the user contacts us for troubleshooting, the user may provide an email address, issue description, screenshots, or log snippets.</li>
      </ul>
      <p>The App does not process end-user device identifiers or website visitor data commonly handled by server-side ad platforms, such as IMEI, IDFA, IDFV, GAID, OAID, MAC address, website visit records, or SDK data. Except for information needed to identify authorized Pages, ad creatives, or Page posts, we do not use impressions, clicks, revenue, retention, or similar performance or engagement data for our own analytics, profiling, or ad targeting.</p>

      <h2>3. Sources of Information</h2>
      <ul>
        <li>User authorization: the user connects an account through Facebook Login, device authorization, web authorization, or by manually entering an Access Token.</li>
        <li>Meta API responses: within the user’s authorized scope, the App calls Meta Graph API and Marketing API to read business assets, Pages, ad accounts, and ad objects that the user can access.</li>
        <li>Local generation: the App generates configuration files, execution results, and local logs based on user actions.</li>
        <li>User-provided materials: the user may provide necessary materials when emailing us for support or data deletion.</li>
      </ul>

      <h2>4. How We Use Information</h2>
      <p>The App uses the information only within the scope of the user’s authorization and active operations, including to:</p>
      <ul>
        <li>Connect the user’s Facebook/Meta account and verify whether the token is valid and permissions are sufficient.</li>
        <li>Read Business Portfolio and Page assets the user can access, helping the user select operable ad accounts and related Pages.</li>
        <li>List ad accounts the user can access and read the selected source campaigns, ad sets, ads, and ad creatives.</li>
        <li>Identify Page posts or original post information in ad creatives so the user can keep original post engagement or reuse creative assets where supported.</li>
        <li>Create or copy ad objects according to the user’s selected target account, budget, schedule, country or region, creative enhancement settings, and initial status. The status of newly created objects is determined by the user’s configuration and is designed so the user can review before delivery.</li>
        <li>Show task previews, execution progress, copy results, and error messages locally.</li>
        <li>Troubleshoot authorization failures, API errors, insufficient permissions, rate limits, proxy connection issues, or copy failures.</li>
        <li>Respond to data deletion, authorization revocation, or technical support requests.</li>
      </ul>

      <h2>5. Local Storage and Optional OAuth Worker</h2>
      <ul>
        <li>The App’s authorization information, user configuration, and execution logs are mainly stored on the user’s local computer, such as authorization files in the software data directory and local configuration files in the software directory.</li>
        <li>When the user chooses “web login authorization,” a Cloudflare Worker only receives the Facebook OAuth callback and relays the one-time authorization code to the local desktop client. It does not exchange, read, validate, or store an Access Token.</li>
        <li>The desktop client uses the locally configured App Secret to exchange the authorization code, obtain a long-lived Access Token, verify the granted permissions, and read the user ID and name. The resulting authorization information is stored locally.</li>
        <li>The Worker code in this project does not receive or persist Access Tokens, App Secrets, ad accounts, ad objects, or execution logs. The cloud service provider may generate necessary access logs according to its infrastructure rules.</li>
      </ul>

      <h2>6. Information Sharing and Third-Party Services</h2>
      <p>We do not sell, rent, or disclose users’ Facebook account information, ad account information, or advertising data to unrelated third parties. To provide the App functions, the following third-party services may be involved:</p>
      <ul>
        <li>Meta/Facebook: used for login authorization, permission checks, business asset and Page list reads, ad account queries, and ad object reading, copying, creation, and updates.</li>
        <li>Cloudflare Worker: used only as an OAuth relay service when the user uses web login authorization.</li>
        <li>User-configured proxy or browser environment: if the user enables proxy or browser automation mode, related network requests may pass through the environment configured by the user.</li>
      </ul>
      <p>We may provide relevant information within the necessary scope if required by laws, regulations, regulators, judicial authorities, or platform compliance requirements, or if necessary to protect the legitimate rights and interests of users, us, or third parties.</p>

      <h2>7. Data Retention and Deletion</h2>
      <p>The App retains relevant data only for the period needed for authorization login, ad copying, task execution, troubleshooting, and compliance. Because the App mainly runs locally, users can delete data in the following ways:</p>
      <ul>
        <li>Disconnect Facebook authorization or clear the Access Token in the App.</li>
        <li>Delete locally stored authorization files, local configuration files, and log files, or uninstall the App.</li>
        <li>In Facebook, go to “Settings &amp; privacy” &gt; “Settings” &gt; “Apps and Websites,” find the App, and remove authorization.</li>
        <li>If the user has submitted support materials by email, the user may email <a href="mailto:Wencyp4084@outlook.fr">Wencyp4084@outlook.fr</a> to request deletion of related support records.</li>
      </ul>

      <h2>8. User Rights</h2>
      <p>Users can view, modify, or delete locally stored configuration and logs at any time, and can revoke Facebook authorization at any time. After authorization is revoked or the token is deleted, the App will no longer be able to read or manage the user’s Facebook/Meta ad accounts.</p>
      <p>If a user wants to access, correct, or delete support records previously submitted to us, the user can contact us using the email address listed in this Policy.</p>

      <h2>9. Security Measures</h2>
      <ul>
        <li>The App calls Meta APIs only when the user actively authorizes and operates the App.</li>
        <li>Authorization files and local configuration files are stored using local file permissions where possible to reduce the risk of access by unrelated users.</li>
        <li>The App does not intentionally display complete Access Tokens, Meta App Secrets, or other sensitive credentials in the interface.</li>
        <li>Users should properly protect their computers, system accounts, Facebook accounts, Access Tokens, Meta App Secrets, local configuration files, and proxy credentials.</li>
      </ul>

      <h2>10. Protection of Minors</h2>
      <p>The App is intended for business users who have ad account management permissions and is not directed to minors. We do not knowingly collect personal information from minors. If you believe a minor has provided personal information to us, please notify us using the contact information in this Policy.</p>

      <h2>11. Policy Updates</h2>
      <p>We may update this Privacy Policy according to changes in product functions, laws and regulations, or Meta platform rules. The updated version will be posted on this page and will be effective as of the date shown on the page.</p>

      <h2>12. Contact Us</h2>
      <p>If you have any questions about this Privacy Policy, data processing, or data deletion, please contact us at: <a href="mailto:Wencyp4084@outlook.fr">Wencyp4084@outlook.fr</a>.</p>
    </article>
  </main>
</body>
</html>`;

const PRIVACY_POLICY_ZH_CN_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Facebook广告自动化隐私政策</title>
  <style>
    body {
      margin: 0;
      background: #f6f7f9;
      color: #1f2937;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
      line-height: 1.7;
    }

    main {
      max-width: 880px;
      margin: 0 auto;
      padding: 40px 20px 64px;
    }

    article {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 32px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
    }

    h1 {
      margin: 0 0 8px;
      font-size: 28px;
      line-height: 1.3;
    }

    h2 {
      margin-top: 28px;
      font-size: 20px;
    }

    p {
      margin: 12px 0;
    }

    ul {
      padding-left: 24px;
    }

    li {
      margin: 6px 0;
    }

    .date {
      color: #6b7280;
      margin-bottom: 24px;
    }

    a {
      color: #2563eb;
    }
  </style>
</head>
<body>
  <main>
    <article>
      <h1>Facebook广告自动化隐私政策</h1>
      <p class="date">生效日期：2026年10月7日</p>

      <p>本隐私政策适用于“Facebook广告自动化”（以下简称“本应用”）。本应用由衢州欢沐贸易有限公司提供，是一款主要在用户本机运行的 Meta/Facebook 广告管理客户端，用于帮助获得授权的用户查看其有权限的广告账户，并按用户配置复制或创建广告对象。</p>
      <p>本应用不是服务器端广告投放平台，也不会以服务器方式长期接收、汇总或保存用户的广告数据。除可选的网页 OAuth 授权中转服务外，广告查询、复制配置、执行结果和日志主要在用户自己的电脑中处理和保存。</p>

      <h2>1. 本应用需要的 Meta 权限</h2>
      <p>本应用仅申请完成账号识别、资产选择、广告查询和广告复制所需的权限或访问能力：</p>
      <ul>
        <li><strong>public_profile：</strong>用于读取授权用户的 Facebook 用户 ID 和姓名，以便在软件界面显示当前授权账号并进行授权状态检查。</li>
        <li><strong>pages_show_list：</strong>用于列出用户有权限访问的 Facebook 主页，便于用户选择广告关联主页，或确认广告素材所使用的主页资产。</li>
        <li><strong>pages_read_engagement：</strong>用于读取用户所管理 Facebook 主页的资料，便于用户核对广告所使用的主页身份。</li>
        <li><strong>business_management：</strong>用于读取和确认用户有权限访问的 Business Portfolio、广告账户、主页等业务资产关系，帮助用户选择可操作的广告资产。</li>
        <li><strong>pages_read_engagement：</strong>用于读取用户有权限访问主页的必要主页内容和互动相关信息，以识别广告素材中的公共主页帖子或原帖信息。</li>
        <li><strong>ads_management：</strong>用于根据用户主动配置，在目标广告账户中复制、创建或更新广告系列、广告组、广告、广告素材和自动规则。</li>
        <li><strong>Marketing API Access Tier：</strong>用于支持本应用在 Meta Marketing API 允许范围内调用广告读取和广告管理接口。</li>
        <li><strong>Business Asset User Profile Access：</strong>用于在业务资产场景下识别授权用户与业务资产的访问关系，辅助权限校验和界面展示。</li>
      </ul>
      <p>本应用不会将上述权限用于与广告复制和广告管理无关的用途，也不会申请 email 等与当前功能无关的个人联系信息。如后续新增权限，我们会在本政策中补充说明其用途。</p>

      <h2>2. 我们可能处理的信息</h2>
      <p>在用户主动授权并使用本应用时，本应用可能会处理以下信息：</p>
      <ul>
        <li>授权信息：Access Token、Token 过期时间、Facebook 用户 ID、姓名、已授权权限和缺失权限。</li>
        <li>业务资产信息：Business Portfolio、广告账户、主页等用户有权限访问的业务资产 ID、名称和资产关系。</li>
        <li>主页信息：用户有权限访问的 Facebook 主页 ID、名称、与广告素材相关的公共主页帖子 ID、原帖信息和必要互动信息。</li>
        <li>广告账户信息：广告账户 ID、名称、账户状态、币种、时区和所属业务资产关系。</li>
        <li>广告对象信息：广告系列、广告组、广告、广告素材的 ID、名称、状态、预算、排期、投放国家或地区、定向配置、创意配置、公共主页帖子 ID、URL 参数和素材增强配置。</li>
        <li>用户填写或选择的配置：源对象、目标广告账户、主页 ID、Pixel ID、复制数量、预算、排期、初始状态、代理设置、授权方式和执行模式。</li>
        <li>本地运行日志：接口调用结果、错误信息、任务执行时间、复制结果、重试记录和权限或限流提示。</li>
        <li>支持信息：当用户主动联系我们排查问题时，用户提供的邮箱、问题描述、截图或日志片段。</li>
      </ul>
      <p>本应用不会处理服务器端广告平台常见的终端用户设备标识或网站访客数据，例如 IMEI、IDFA、IDFV、GAID、OAID、MAC 地址、网站访问记录或 SDK 数据。除识别授权主页、广告素材或公共主页帖子所需的信息外，本应用不会将展示、点击、收入、留存等成效数据用于我司自有分析、画像或广告定向。</p>

      <h2>3. 信息来源</h2>
      <ul>
        <li>用户授权：用户通过 Facebook 登录、设备授权、网页授权或手动填写 Access Token 的方式连接账号。</li>
        <li>Meta 接口返回：本应用在用户授权范围内调用 Meta Graph API 和 Marketing API，读取用户有权限访问的业务资产、主页、广告账户和广告对象。</li>
        <li>用户本机生成：本应用根据用户操作生成配置文件、执行结果和本地日志。</li>
        <li>用户主动提供：用户发送邮件请求支持或删除数据时提供的必要材料。</li>
      </ul>

      <h2>4. 我们如何使用信息</h2>
      <p>本应用仅在用户授权和主动操作范围内使用上述信息，用途包括：</p>
      <ul>
        <li>连接用户的 Facebook/Meta 账号，并验证 Token 是否有效、权限是否充足。</li>
        <li>读取用户有权限访问的 Business Portfolio 和主页资产，帮助用户选择可操作的广告账户和广告关联主页。</li>
        <li>列出用户有权限访问的广告账户，读取用户选择的源广告系列、广告组、广告和广告素材。</li>
        <li>识别广告素材中的公共主页帖子或原帖信息，用于按用户选择保留原帖互动或复用素材。</li>
        <li>按照用户选择的目标账户、预算、排期、国家或地区、素材增强和初始状态创建或复制广告对象。新建对象的状态由用户配置决定，默认用于让用户确认后再投放。</li>
        <li>在本机展示任务预览、执行进度、复制结果和错误信息。</li>
        <li>排查授权失败、接口错误、权限不足、限流、代理连接或复制失败等问题。</li>
        <li>响应用户的数据删除、撤销授权或技术支持请求。</li>
      </ul>

      <h2>5. 本地存储与可选 OAuth Worker</h2>
      <ul>
        <li>本应用的授权信息、用户配置和执行日志主要保存在用户本机，例如软件数据目录中的授权文件，以及软件目录中的本地配置文件。</li>
        <li>用户选择“网页登录授权”时，Cloudflare Worker 只接收 Facebook OAuth 回调，并把一次性 authorization code 中转给本地桌面客户端；Worker 不换取、不读取、不校验也不保存 Access Token。</li>
        <li>桌面客户端使用本机配置的 App Secret 换取长期 Access Token、检查已授权权限并读取用户 ID 和姓名，授权结果保存在本机。</li>
        <li>本项目的 Worker 代码不接收或持久化 Access Token、App Secret、广告账户、广告对象或执行日志。云服务商可能根据其基础设施规则产生必要的访问日志。</li>
      </ul>

      <h2>6. 信息共享与第三方服务</h2>
      <p>本应用不会出售、出租或向无关第三方披露用户的 Facebook 账号信息、广告账户信息或广告数据。为实现功能，本应用可能涉及以下第三方服务：</p>
      <ul>
        <li>Meta/Facebook：用于登录授权、权限检查、业务资产和主页列表读取、广告账户查询、广告对象读取、复制、创建和更新。</li>
        <li>Cloudflare Worker：仅在用户使用网页登录授权时作为 OAuth 中转服务。</li>
        <li>用户自行配置的代理或浏览器环境：如果用户启用代理或浏览器自动化模式，相关网络请求会经过用户配置的环境。</li>
      </ul>
      <p>如法律法规、监管机关、司法机关或平台合规要求需要，或为保护用户、我们或第三方的合法权益，我们可能在必要范围内提供相关信息。</p>

      <h2>7. 数据保留与删除</h2>
      <p>本应用仅在实现授权登录、广告复制、任务执行和故障排查所需期间保留相关数据。由于本应用主要在用户本机运行，用户可以通过以下方式删除数据：</p>
      <ul>
        <li>在本应用中断开 Facebook 授权或清空 Access Token。</li>
        <li>删除本机保存的授权文件、本地配置文件和日志文件，或卸载本应用。</li>
        <li>在 Facebook 中进入“设置和隐私” &gt; “设置” &gt; “应用和网站”，找到本应用并移除授权。</li>
        <li>如曾通过邮件提交支持材料，可发送邮件至 <a href="mailto:Wencyp4084@outlook.fr">Wencyp4084@outlook.fr</a> 请求删除相关支持记录。</li>
      </ul>

      <h2>8. 用户权利</h2>
      <p>用户可以随时查看、修改或删除本机保存的配置和日志，也可以随时撤销 Facebook 授权。撤销授权或删除 Token 后，本应用将无法继续读取或管理用户的 Facebook/Meta 广告账户。</p>
      <p>如果用户希望访问、更正或删除曾主动提交给我们的支持记录，可以通过本政策载明的邮箱联系我们。</p>

      <h2>9. 安全措施</h2>
      <ul>
        <li>本应用仅在用户主动授权和操作时调用 Meta 接口。</li>
        <li>授权文件和本地配置文件会尽量使用本机文件权限进行保存，降低无关用户读取风险。</li>
        <li>本应用不会在界面中主动展示完整 Access Token、Meta App Secret 或其他敏感凭证。</li>
        <li>用户应妥善保管自己的电脑、系统账号、Facebook 账号、Access Token、Meta App Secret、本地配置文件和代理凭据。</li>
      </ul>

      <h2>10. 未成年人保护</h2>
      <p>本应用面向具备广告账户管理权限的商业用户，不面向未成年人提供服务。我们不会故意收集未成年人的个人信息。如果你认为未成年人向我们提供了个人信息，请通过本政策载明的联系方式通知我们。</p>

      <h2>11. 政策更新</h2>
      <p>我们可能会根据产品功能、法律法规或 Meta 平台规则的变化更新本隐私政策。更新后的版本将在本页面发布，并以页面显示的生效日期为准。</p>

      <h2>12. 联系我们</h2>
      <p>如果你对本隐私政策、数据处理或数据删除有任何问题，请通过以下方式联系我们：<a href="mailto:Wencyp4084@outlook.fr">Wencyp4084@outlook.fr</a>。</p>
    </article>
  </main>
</body>
</html>`;

const DATA_DELETION_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Facebook广告自动化用户数据删除说明</title>
  <style>
    body {
      margin: 0;
      background: #f6f7f9;
      color: #1f2937;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
      line-height: 1.7;
    }

    main {
      max-width: 880px;
      margin: 0 auto;
      padding: 40px 20px 64px;
    }

    article {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 32px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
    }

    h1 {
      margin: 0 0 8px;
      font-size: 28px;
      line-height: 1.3;
    }

    h2 {
      margin-top: 28px;
      font-size: 20px;
    }

    p {
      margin: 12px 0;
    }

    ul,
    ol {
      padding-left: 24px;
    }

    li {
      margin: 6px 0;
    }

    code {
      background: #f3f4f6;
      border-radius: 4px;
      padding: 2px 5px;
      font-family: Consolas, "SFMono-Regular", monospace;
    }

    .date {
      color: #6b7280;
      margin-bottom: 24px;
    }

    a {
      color: #2563eb;
    }
  </style>
</head>
<body>
  <main>
    <article>
      <h1>Facebook广告自动化用户数据删除说明</h1>
      <p class="date">生效日期：2026年6月15日</p>

      <p>本页面说明用户如何删除“Facebook广告自动化”（以下简称“本应用”）相关的数据。本应用由衢州欢沐贸易有限公司提供，用于在用户主动授权后读取和管理其有权限的 Meta/Facebook 广告账户。</p>

      <h2>1. 适用范围</h2>
      <p>本删除说明适用于用户通过 Facebook 登录、设备授权、网页登录授权或手动 Access Token 使用本应用时产生的数据，包括：</p>
      <ul>
        <li>Facebook 用户 ID、姓名、授权状态和已授权权限范围。</li>
        <li>用户授权的广告账户 ID、广告账户名称、币种、时区和账户状态。</li>
        <li>广告系列、广告组、广告、广告素材、公共主页帖子 ID、投放设置和复制配置。</li>
        <li>Access Token、Token 过期时间和授权模式配置。</li>
        <li>本地运行日志、接口调用结果、错误信息和任务执行记录。</li>
      </ul>

      <h2>2. 在本应用中断开授权</h2>
      <ol>
        <li>打开本应用。</li>
        <li>进入 Facebook 授权或授权设置区域。</li>
        <li>点击“断开授权”“清除授权”或切换并清空当前 Access Token。</li>
        <li>确认授权状态变为未连接。</li>
      </ol>
      <p>断开授权后，本应用将无法继续读取或管理用户的 Facebook/Meta 广告账户。</p>

      <h2>3. 删除本机保存的数据</h2>
      <p>本应用是本地桌面工具，授权信息和运行日志通常保存在用户自己的电脑中。用户可以关闭本应用后，删除软件运行目录中的以下文件或文件夹：</p>
      <ul>
        <li><code>fb-ads.local.json</code>：本地授权配置，可能包含 Access Token、授权用户信息、Meta App 配置和代理配置。</li>
        <li><code>config-profiles.json</code>：本地任务配置，可能包含用户保存的广告复制配置、账户选择和执行参数。</li>
        <li><code>logs</code> 文件夹：本地运行日志，可能包含接口调用结果、错误信息和任务执行记录。</li>
      </ul>
      <p>删除这些本地文件后，本应用将失去已保存的授权信息、任务配置和历史日志。重新使用时需要重新授权或重新填写配置。</p>

      <h2>4. 在 Facebook 中移除应用授权</h2>
      <p>用户也可以在 Facebook 账号中移除本应用授权：</p>
      <ol>
        <li>打开 Facebook。</li>
        <li>进入“设置和隐私” &gt; “设置”。</li>
        <li>进入“应用和网站”。</li>
        <li>找到本应用，名称可能显示为“Facebook广告自动化”或“auto-api-business”。</li>
        <li>点击“移除”，确认撤销授权。</li>
      </ol>
      <p>移除授权后，本应用已保存的 Access Token 将失效或无法继续用于访问用户的 Facebook/Meta 数据。</p>

      <h2>5. 邮件删除请求</h2>
      <p>如果用户希望我们协助删除与本应用相关的支持记录、问题排查记录或其他可能由人工支持过程中保存的信息，可以发送邮件至：</p>
      <p><a href="mailto:Wencyp4084@outlook.fr">Wencyp4084@outlook.fr</a></p>
      <p>邮件中请说明：</p>
      <ul>
        <li>请求删除“Facebook广告自动化”相关数据。</li>
        <li>Facebook 用户 ID 或授权时显示的姓名。</li>
        <li>需要删除的数据类型，例如授权记录、日志、支持记录或问题截图。</li>
      </ul>
      <p>收到请求后，我们会在合理时间内处理，并通过邮件回复处理结果。</p>

      <h2>6. 注意事项</h2>
      <ul>
        <li>本应用不会出售、出租或公开披露用户的 Facebook 账号信息、广告账户信息或广告数据。</li>
        <li>用户删除本机文件前，可以自行备份需要保留的任务配置。</li>
        <li>如果用户仅在本机使用本应用，并且没有向我们发送日志或截图，相关数据通常只保存在用户自己的电脑中。</li>
        <li>撤销 Facebook 授权后，用户可以随时重新登录并重新授权。</li>
      </ul>

      <h2>7. 联系方式</h2>
      <p>如果你对数据删除、隐私政策或授权撤销有任何问题，请联系：<a href="mailto:Wencyp4084@outlook.fr">Wencyp4084@outlook.fr</a>。</p>
    </article>
  </main>
</body>
</html>`;
