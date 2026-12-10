const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const {
  compareRegionToCountry,
  pickRegionTextCandidate
} = require('./test-zhiwen-region-check');
const {
  findOriginalPostReuseCheckbox
} = require('./test-zhiwen-duplicate-dialog-checkbox');

// 智纹浏览器 + Ads Manager 广告组复制独立测试脚本。
// 默认只 dry-run 打印计划；加 --browser-adset-copy 才会接管智纹浏览器。
// 关键安全边界：
// - 只复制到 Ads Manager 草稿并做校验，绝不点击“发布”。
// - “非原帖”模式优先按 checkbox 的可访问名称/label 识别；语言未覆盖时只接受唯一已勾选候选。
// - 找不到明确的原帖互动 checkbox 就停止，绝不按位置猜测。
// - 地区只读取并和目标地区比较，不点击、不输入、不删除地区；不一致时写日志和截图后退出。
// - 每个关键动作之间随机等待，兼顾网络加载和模拟人工节奏。

const HUMAN_DELAY_MIN_MS = 1_500;
const HUMAN_DELAY_MAX_MS = 3_500;

const DEFAULT_ADSET_COPY_FIXTURE = {
  name: 'zhiwen-adset-copy-paused-2026-07-22',
  operation: {
    type: 'duplicate_adset',
    sourceType: 'adset',
    sourceAdSetId: '120250128345180092',
    selectedAdSetIds: ['120250128345180092'],
    copyCount: 1,
    initialStatus: 'PAUSED',
    publish: false,
    createRules: false
  },
  browser: {
    provider: 'zhiwen',
    profileId: '2068608751060201472',
    apiAddress: 'http://127.0.0.1',
    apiPort: 55555,
    host: 'http://127.0.0.1',
    port: 55555,
    appId: '',
    appSecret: ''
  },
  account: {
    id: 'act_1011174294820653',
    numericId: '1011174294820653'
  },
  budget: {
    amount: 1,
    currency: 'USD'
  },
  delivery: {
    country: 'US',
    timezone: 'America/Los_Angeles',
    startTime: '2026-07-22T16:33'
  }
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.selfTest) {
    runSelfTests();
    return;
  }

  const fixture = buildFixtureFromArgs(args);
  validateConfig(fixture);

  const automationConfig = toAutomationConfig(fixture);
  const preview = buildPreview(fixture, args);

  console.log(JSON.stringify(preview, null, 2));

  if (!args.browserAdsetCopy) {
    console.log('Dry run complete. Add --browser-adset-copy to operate Zhiwen browser without publishing.');
    return;
  }

  await runAdSetCopyDraft(automationConfig);
}

function parseArgs(argv) {
  const parsed = {
    browserAdsetCopy: false,
    selfTest: false,
    accountId: '',
    adSetId: '',
    country: '',
    profileId: '',
    zhiwenHost: '',
    zhiwenPort: 0
  };

  for (const arg of argv) {
    if (arg === '--browser-adset-copy') {
      parsed.browserAdsetCopy = true;
    } else if (arg === '--self-test') {
      parsed.selfTest = true;
    } else if (arg.startsWith('--account-id=')) {
      parsed.accountId = arg.slice('--account-id='.length);
    } else if (arg.startsWith('--adset-id=')) {
      parsed.adSetId = arg.slice('--adset-id='.length);
    } else if (arg.startsWith('--country=')) {
      parsed.country = arg.slice('--country='.length);
    } else if (arg.startsWith('--profile-id=')) {
      parsed.profileId = arg.slice('--profile-id='.length);
    } else if (arg.startsWith('--zhiwen-host=')) {
      parsed.zhiwenHost = arg.slice('--zhiwen-host='.length);
    } else if (arg.startsWith('--zhiwen-port=')) {
      parsed.zhiwenPort = Number(arg.slice('--zhiwen-port='.length));
    }
  }

  return parsed;
}

function buildFixtureFromArgs(args) {
  const fixture = JSON.parse(JSON.stringify(DEFAULT_ADSET_COPY_FIXTURE));

  if (args.accountId) {
    fixture.account.id = args.accountId;
    fixture.account.numericId = args.accountId.replace(/^act_/, '');
  }
  if (args.adSetId) {
    fixture.operation.sourceAdSetId = args.adSetId;
    fixture.operation.selectedAdSetIds = [args.adSetId];
  }
  if (args.country) {
    fixture.delivery.country = args.country;
  }
  if (args.profileId) {
    fixture.browser.profileId = args.profileId;
  }
  if (args.zhiwenHost) {
    fixture.browser.apiAddress = args.zhiwenHost;
    fixture.browser.host = args.zhiwenHost;
  }
  if (args.zhiwenPort) {
    fixture.browser.apiPort = args.zhiwenPort;
    fixture.browser.port = args.zhiwenPort;
  }

  return fixture;
}

function validateConfig(value) {
  const required = [
    ['operation.sourceAdSetId', value.operation && value.operation.sourceAdSetId],
    ['browser.profileId', value.browser && value.browser.profileId],
    ['account.id', value.account && value.account.id],
    ['delivery.country', value.delivery && value.delivery.country]
  ];

  const missing = required
    .filter(([, fieldValue]) => fieldValue === undefined || fieldValue === null || fieldValue === '')
    .map(([field]) => field);

  if (missing.length > 0) {
    throw new Error(`Missing required config field(s): ${missing.join(', ')}`);
  }

  if (value.operation.publish !== false) {
    throw new Error('Refusing config: operation.publish must be false.');
  }
  if (value.operation.initialStatus !== 'PAUSED') {
    throw new Error('Refusing config: operation.initialStatus must be PAUSED.');
  }
}

function buildPreview(value, args = {}) {
  const automationConfig = toAutomationConfig(value);
  const adsManagerUrl = buildAdsManagerAdSetUrl(automationConfig.accountId, automationConfig.sourceId);

  return {
    strictNonOriginalAdSet: true,
    dryRun: !args.browserAdsetCopy,
    warning: args.browserAdsetCopy
      ? 'Browser automation will duplicate the selected ad set as a draft, confirm non-original-post mode, compare inherited region, and stop before Publish.'
      : 'Dry run only. Add --browser-adset-copy to operate Zhiwen browser without publishing.',
    adsManagerUrl,
    operation: {
      type: 'duplicate_adset',
      sourceType: 'adset',
      selectedAdSetIds: [automationConfig.sourceId],
      copyCount: automationConfig.copyCount,
      initialStatus: automationConfig.initialStatus
    },
    publish: false,
    automationConfig,
    plannedTask: toPlannedTask(value)
  };
}

function buildAdsManagerAdSetUrl(accountId, sourceAdSetId) {
  const url = new URL('https://adsmanager.facebook.com/adsmanager/manage/adsets');
  url.searchParams.set('act', String(accountId).replace(/^act_/, ''));
  url.searchParams.set('selected_adset_ids', sourceAdSetId);
  return url.toString();
}

async function runAdSetCopyDraft(automationConfig) {
  const { PlaywrightAdsManagerCampaignDriver } = loadAdsManagerDriver();

  console.log('Opening Zhiwen browser profile...');
  const connection = await openZhiwenBrowser(automationConfig);

  try {
    const page = connection.page;
    const driver = new PlaywrightAdsManagerCampaignDriver(page);

    console.log('Opening Ads Manager selected ad set...');
    await humanDelay(page, 'before opening Ads Manager ad set');
    await page.goto(buildAdsManagerAdSetUrl(automationConfig.accountId, automationConfig.sourceId), {
      waitUntil: 'domcontentloaded',
      timeout: 180_000
    });
    await waitForAdsManagerSettled(page, 'after opening Ads Manager ad set');
    await driver.assertReady();

    console.log('Starting ad set duplicate flow...');
    await humanDelay(page, 'before duplicate');
    await driver.startDuplicate();
    await waitForAdsManagerSettled(page, 'after duplicate dialog opens');
    await driver.setDuplicateCount(1);
    await humanDelay(page, 'after duplicate count');

    console.log('Confirming strict non-original-post mode...');
    await disableOriginalPostReuseOrStop(page, automationConfig);
    await humanDelay(page, 'after disabling original-post reuse');

    console.log('Confirming duplicate after non-original mode was handled...');
    await driver.confirmDuplicate();
    await waitForAdsManagerSettled(page, 'after duplicate confirmation');

    console.log('Checking inherited original region before any draft configuration...');
    await dismissBlockingModalIfPresent(page);
    await humanDelay(page, 'before region check');
    await openAdSetEditorForRegionRead(driver, page, automationConfig);
    await waitForAdsManagerSettled(page, 'after opening ad set editor for region check');

    const regionCheck = await checkInheritedOriginalRegion(page, automationConfig);
    if (!regionCheck.matches) {
      const artifact = await writeBrowserArtifact(page, automationConfig, 'region-mismatch', {
        status: 'adset-region-mismatch-stopped',
        published: false,
        sourceAdSetId: automationConfig.sourceId,
        expectedCountry: automationConfig.country,
        expectedLabels: regionCheck.expectedLabels,
        matchedLabels: regionCheck.matchedLabels,
        detectedRegionText: regionCheck.detectedRegionText,
        reason: regionCheck.reason,
        currentUrl: page.url()
      });
      console.log(JSON.stringify({
        status: 'adset-region-mismatch-stopped',
        nonOriginalModeConfirmed: true,
        published: false,
        expectedCountry: automationConfig.country,
        expectedLabels: regionCheck.expectedLabels,
        detectedRegionText: regionCheck.detectedRegionText,
        reason: regionCheck.reason,
        currentUrl: page.url(),
        screenshotPath: artifact.screenshotPath,
        logPath: artifact.logPath
      }, null, 2));
      return;
    }

    const artifact = await writeBrowserArtifact(page, automationConfig, 'region-matched', {
      status: 'adset-region-matched-stopped-before-publish',
      published: false,
      sourceAdSetId: automationConfig.sourceId,
      expectedCountry: automationConfig.country,
      detectedRegionText: regionCheck.detectedRegionText,
      reason: regionCheck.reason,
      currentUrl: page.url()
    });
    console.log(JSON.stringify({
      status: 'adset-region-matched-stopped-before-publish',
      nonOriginalModeConfirmed: true,
      published: false,
      expectedCountry: automationConfig.country,
      detectedRegionText: regionCheck.detectedRegionText,
      currentUrl: page.url(),
      screenshotPath: artifact.screenshotPath,
      logPath: artifact.logPath
    }, null, 2));
  } finally {
    await Promise.resolve(connection.disconnect()).catch(() => undefined);
    console.log('Disconnected CDP. Zhiwen profile was not closed by this script.');
  }
}

function loadAdsManagerDriver() {
  const driverPath = path.join(__dirname, '..', 'dist', 'main', 'main', 'services', 'playwrightAdsManagerCampaignDriver.js');
  if (!fs.existsSync(driverPath)) {
    throw new Error('Cannot find compiled Ads Manager driver. Run pnpm run build:main before browser automation.');
  }
  return require(driverPath);
}

async function openAdSetEditorForRegionRead(driver, page, automationConfig) {
  // 地区在广告组层级。这里仅打开/确认广告组编辑器用于读取，不操作地区控件。
  if (typeof driver.openAdSetEditor !== 'function') {
    throw new Error('Ads Manager driver does not expose openAdSetEditor for region-only check.');
  }

  try {
    await driver.openAdSetEditor();
  } catch (error) {
    const artifact = await writeBrowserArtifact(page, automationConfig, 'open-adset-for-region-failed');
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${message}. Screenshot: ${artifact.screenshotPath}`);
  }
}

async function checkInheritedOriginalRegion(page, automationConfig) {
  const detectedRegionText = await readCurrentRegionText(page);
  const comparison = compareRegionToCountry(detectedRegionText, automationConfig.country);
  console.log(JSON.stringify({
    status: 'adset-region-check',
    expectedCountry: automationConfig.country,
    expectedLabels: comparison.expectedLabels,
    detectedRegionText: comparison.detectedRegionText,
    matches: comparison.matches,
    reason: comparison.reason
  }, null, 2));
  return comparison;
}

async function readCurrentRegionText(page) {
  // Meta 的地区块可能在滚动容器较下方。只滚动页面读取文本，不操作地区控件。
  for (const ratio of [0, 0.25, 0.5, 0.7, 0.9, 1]) {
    await scrollLikelyEditorContainer(page, ratio);
    await page.waitForTimeout(800);
    const visibleTexts = await collectVisibleRegionTexts(page);
    const candidate = pickRegionTextCandidate(visibleTexts);
    if (candidate) {
      return candidate;
    }
  }

  const bodyText = await page.locator('body').innerText({ timeout: 5_000 }).catch(() => '');
  return pickRegionTextCandidate(bodyText.split('\n'));
}

async function scrollLikelyEditorContainer(page, ratio) {
  await page.evaluate((scrollRatio) => {
    const elements = Array.from(document.querySelectorAll('main, section, div'));
    const candidates = elements
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          element,
          scrollHeight: element.scrollHeight,
          clientHeight: element.clientHeight,
          area: rect.width * rect.height
        };
      })
      .filter((entry) =>
        entry.scrollHeight > entry.clientHeight + 100 &&
        entry.clientHeight > 300 &&
        entry.area > 100_000
      )
      .sort((left, right) =>
        (right.scrollHeight - right.clientHeight) - (left.scrollHeight - left.clientHeight)
      );

    const target = candidates[0]?.element || document.scrollingElement || document.documentElement;
    target.scrollTop = Math.round((target.scrollHeight - target.clientHeight) * scrollRatio);
    window.scrollTo(0, Math.round((document.documentElement.scrollHeight - window.innerHeight) * scrollRatio));
  }, ratio).catch(() => undefined);
}

async function collectVisibleRegionTexts(page) {
  return page.evaluate(() => {
    const marker = /(地区|国家|Locations?|Countries?|Country|Lokalizacje|Kraje)/i;
    const values = [];
    const seen = new Set();

    function isVisible(element) {
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.visibility !== 'hidden' &&
        style.display !== 'none' &&
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom >= 0 &&
        rect.top <= window.innerHeight;
    }

    for (const element of document.querySelectorAll('[role="button"], [aria-label], label, span, div')) {
      if (!isVisible(element)) {
        continue;
      }
      const text = (element.getAttribute('aria-label') || element.innerText || element.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text || text.length > 240 || !marker.test(text) || seen.has(text)) {
        continue;
      }
      seen.add(text);
      values.push(text);
    }

    return values;
  }).catch(() => []);
}

async function dismissBlockingModalIfPresent(page) {
  // Meta 有时会弹出推荐说明弹窗挡住编辑器点击。
  // 这里优先按已知弹窗结构关闭右上角按钮，不依赖“确定/关闭”等语言文案。
  const surface = page.locator('[data-surface="/am/lib:GeoIllustrationModal"]').first();
  const modal = await surface.isVisible().catch(() => false)
    ? surface
    : page.getByRole('dialog').last();

  if (!await modal.isVisible().catch(() => false)) {
    return false;
  }

  const buttons = modal.locator('[role="button"], button');
  const candidates = [];
  const count = await buttons.count().catch(() => 0);

  for (let index = 0; index < count; index += 1) {
    const button = buttons.nth(index);
    if (!await button.isVisible().catch(() => false)) {
      continue;
    }
    const box = await button.boundingBox().catch(() => null);
    if (!box) {
      continue;
    }
    candidates.push({ index, x: box.x, y: box.y, width: box.width, height: box.height });
  }

  if (candidates.length === 0) {
    await page.keyboard.press('Escape').catch(() => undefined);
    await humanDelay(page, 'after Escape closes modal');
    return true;
  }

  candidates.sort((left, right) => left.y - right.y || right.x - left.x);
  await buttons.nth(candidates[0].index).click({ timeout: 5_000 });
  await humanDelay(page, 'after modal close click');
  return true;
}

async function disableOriginalPostReuseOrStop(page, automationConfig) {
  try {
    await disableOriginalPostReuseCheckbox(page);
    console.log('Non-original-post mode confirmed: original post reuse/social proof was disabled.');
  } catch (error) {
    const artifact = await writeBrowserArtifact(page, automationConfig, 'non-original-not-confirmed');
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Cannot confirm non-original-post mode, stopped before duplicate confirmation. Screenshot: ${artifact.screenshotPath}. Root error: ${message}`
    );
  }
}

async function disableOriginalPostReuseCheckbox(page) {
  const dialog = page.getByRole('dialog').first();
  if (!await dialog.isVisible().catch(() => false)) {
    throw new Error('Duplicate dialog is not visible.');
  }

  const checkbox = await findOriginalPostReuseCheckbox(dialog);
  if (!checkbox) {
    throw new Error('Cannot identify original-post reuse checkbox by name/label or unique checked fallback.');
  }

  if (await isChecked(checkbox)) {
    await checkbox.uncheck({ timeout: 5_000 }).catch(async () => {
      await checkbox.click({ timeout: 5_000 });
    });
    await humanDelay(page, 'after unchecking original-post reuse');
  }

  if (await isChecked(checkbox)) {
    throw new Error('Original-post reuse checkbox is still checked after attempting to disable it.');
  }
}

async function isChecked(locator) {
  const checked = await locator.isChecked().catch(() => null);
  if (checked !== null) {
    return checked;
  }
  return locator.evaluate((element) =>
    element.getAttribute('aria-checked') === 'true' ||
    (element instanceof HTMLInputElement && element.checked)
  ).catch(() => false);
}

async function waitForAdsManagerSettled(page, reason) {
  await page.waitForLoadState('domcontentloaded', { timeout: 30_000 }).catch(() => undefined);
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
  await humanDelay(page, reason);
}

async function humanDelay(page, reason) {
  const waitMs = randomInt(HUMAN_DELAY_MIN_MS, HUMAN_DELAY_MAX_MS);
  console.log(`Waiting ${waitMs}ms (${reason})`);
  await page.waitForTimeout(waitMs);
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function openZhiwenBrowser(automationConfig) {
  const health = await postZhiwen(automationConfig, '/health', {});
  if (health.success !== true) {
    throw new Error(health.msg || 'Zhiwen browser client is not ready.');
  }

  const opened = await postZhiwen(automationConfig, '/browser/open', {
    id: automationConfig.zhiwenProfileId
  });
  if (opened.success !== true || (opened.code !== undefined && opened.code !== 200)) {
    throw new Error(opened.msg || 'Failed to open Zhiwen browser profile.');
  }

  const debuggerAddress = readDebuggerAddress(opened);
  if (!debuggerAddress) {
    throw new Error('Zhiwen did not return a CDP debugger address.');
  }

  const { chromium } = loadPlaywright();
  const browser = await chromium.connectOverCDP(normalizeDebuggerAddress(debuggerAddress));
  const context = browser.contexts()[0];
  if (!context) {
    await browser.close();
    throw new Error('Zhiwen browser has no reusable default context.');
  }

  const page = await context.newPage();
  await Promise.resolve(page.bringToFront()).catch(() => undefined);

  return {
    browser,
    context,
    page,
    disconnect: () => browser.close()
  };
}

async function postZhiwen(automationConfig, route, payload) {
  const body = {
    ...payload,
    ...buildSignaturePayload(automationConfig.zhiwenAppId, automationConfig.zhiwenAppSecret)
  };
  const response = await fetch(`${buildZhiwenBaseUrl(automationConfig)}${route}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  const responseBody = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(responseBody.msg || `Zhiwen request failed: HTTP ${response.status}`);
  }
  return responseBody;
}

function buildZhiwenBaseUrl(automationConfig) {
  const host = /^https?:\/\//i.test(automationConfig.zhiwenHost)
    ? automationConfig.zhiwenHost
    : `http://${automationConfig.zhiwenHost}`;
  return `${host.replace(/\/+$/, '')}:${automationConfig.zhiwenPort}`;
}

function buildSignaturePayload(appId, appSecret) {
  if (!appId || !appSecret) {
    return {};
  }
  const first = createHash('md5').update(`${appId}${appSecret}`).digest('hex');
  return {
    signature: createHash('md5').update(first).digest('hex')
  };
}

function readDebuggerAddress(response) {
  return response.data?.http ||
    response.http ||
    extractDebuggerAddress(response.data?.ws || response.ws || '');
}

function extractDebuggerAddress(ws) {
  return ws.match(/:\/\/([^/]+)/)?.[1] || '';
}

function normalizeDebuggerAddress(address) {
  return /^https?:\/\//i.test(address) ? address : `http://${address}`;
}

function loadPlaywright() {
  try {
    return require('playwright');
  } catch (error) {
    const coreFallback = resolvePnpmPackage('playwright-core');
    if (coreFallback) {
      return require(coreFallback);
    }
    const playwrightFallback = resolvePnpmPackage('playwright');
    if (playwrightFallback) {
      return require(playwrightFallback);
    }
    throw error;
  }
}

function resolvePnpmPackage(packageName) {
  const pnpmDir = path.join(__dirname, '..', 'node_modules', '.pnpm');
  const entries = fs.existsSync(pnpmDir)
    ? fs.readdirSync(pnpmDir, { withFileTypes: true })
    : [];
  const packageDir = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .find((entryName) => entryName.startsWith(`${packageName}@`));

  if (!packageDir) {
    return '';
  }

  const candidate = path.join(pnpmDir, packageDir, 'node_modules', packageName);
  return fs.existsSync(candidate) ? candidate : '';
}

async function writeBrowserArtifact(page, automationConfig, label, logPayload) {
  const logDir = path.join(__dirname, 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const screenshotPath = path.join(
    logDir,
    `zhiwen-adset-non-original-${label}-${automationConfig.sourceId}-${stamp}.png`
  );
  await page.screenshot({ path: screenshotPath, fullPage: true });

  let logPath = '';
  if (logPayload) {
    logPath = path.join(
      logDir,
      `zhiwen-adset-non-original-${label}-${automationConfig.sourceId}-${stamp}.json`
    );
    fs.writeFileSync(logPath, JSON.stringify({
      ...logPayload,
      screenshotPath,
      writtenAt: new Date().toISOString()
    }, null, 2), 'utf8');
  }

  return { screenshotPath, logPath };
}

function toAutomationConfig(value) {
  const accountId = value.account.id;
  const sourceId = value.operation.sourceAdSetId;

  return {
    authorizationMode: 'facebook-device',
    accessToken: '',
    accessTokenExpiresAt: '',
    facebookUserId: '',
    facebookUserName: '',
    facebookOAuthWorkerUrl: '',
    apiVersion: 'v25.0',
    accountId,
    targetAccountIds: [accountId],
    pageId: '',
    pixelId: '',
    sourceType: 'adset',
    sourceName: '',
    sourceId,
    sourceNamesByAccount: {},
    sourceIdsByAccount: {
      [accountId]: sourceId
    },
    copyCount: value.operation.copyCount || 1,
    keepSocialProof: false,
    useZhiwenBrowser: true,
    enableAdvancedCreativeEnhancements: true,
    enableRequiredCreativeEnhancements: true,
    deepCopy: false,
    budget: value.budget?.amount || 1,
    currency: value.budget?.currency || 'USD',
    country: value.delivery.country,
    startTime: value.delivery.startTime || '',
    timezone: value.delivery.timezone || '',
    initialStatus: value.operation.initialStatus || 'PAUSED',
    executionMode: 'simulation',
    proxy: {
      enabled: false,
      type: 'http',
      host: '',
      port: 0,
      username: '',
      password: ''
    },
    zhiwenHost: value.browser.apiAddress || value.browser.host || 'http://127.0.0.1',
    zhiwenPort: value.browser.apiPort || value.browser.port || 55555,
    zhiwenAppId: value.browser.appId || '',
    zhiwenAppSecret: value.browser.appSecret || '',
    zhiwenProfileId: value.browser.profileId,
    createRules: false,
    ruleTemplate: {
      id: 'custom',
      name: '',
      applyLevel: '',
      enabled: false,
      conditionsJson: '{}',
      actionJson: '{}',
      schedule: 'SEMI_HOURLY'
    }
  };
}

function toPlannedTask(value) {
  const accountId = value.account.id;
  const sourceId = value.operation.sourceAdSetId;

  return {
    id: 'test-task-adset-non-original-1',
    index: 1,
    sourceType: 'adset',
    sourceName: '',
    sourceId,
    accountId,
    pageId: '',
    keepSocialProof: false,
    enableAdvancedCreativeEnhancements: true,
    enableRequiredCreativeEnhancements: true,
    deepCopy: false,
    budget: value.budget?.amount || 1,
    currency: value.budget?.currency || 'USD',
    country: value.delivery.country,
    scheduledStartTime: value.delivery.startTime || '',
    timezone: value.delivery.timezone || '',
    initialStatus: value.operation.initialStatus || 'PAUSED',
    ruleTemplateId: '',
    status: 'pending'
  };
}

function runSelfTests() {
  test('builds an Ads Manager ad sets URL with selected_adset_ids', () => {
    const url = buildAdsManagerAdSetUrl('act_1011174294820653', '120250128345180092');
    const parsed = new URL(url);

    assert.equal(parsed.origin, 'https://adsmanager.facebook.com');
    assert.equal(parsed.pathname, '/adsmanager/manage/adsets');
    assert.equal(parsed.searchParams.get('act'), '1011174294820653');
    assert.equal(parsed.searchParams.get('selected_adset_ids'), '120250128345180092');
    assert.equal(parsed.searchParams.has('selected_campaign_ids'), false);
  });

  test('maps the ad set fixture to an adset automation config', () => {
    const automationConfig = toAutomationConfig(DEFAULT_ADSET_COPY_FIXTURE);

    assert.equal(automationConfig.sourceType, 'adset');
    assert.equal(automationConfig.sourceId, '120250128345180092');
    assert.equal(automationConfig.accountId, 'act_1011174294820653');
    assert.equal(automationConfig.zhiwenProfileId, '2068608751060201472');
    assert.equal(automationConfig.zhiwenPort, 55555);
    assert.equal(automationConfig.keepSocialProof, false);
  });

  test('preview stays in dry-run mode until the browser flag is passed', () => {
    const preview = buildPreview(DEFAULT_ADSET_COPY_FIXTURE, { browserAdsetCopy: false });

    assert.equal(preview.dryRun, true);
    assert.equal(preview.operation.type, 'duplicate_adset');
    assert.equal(preview.publish, false);
    assert.match(preview.adsManagerUrl, /selected_adset_ids=120250128345180092/);
  });

  test('CLI overrides keep the script on the ad set level', () => {
    const args = parseArgs([
      '--account-id=1011174294820653',
      '--adset-id=120999',
      '--country=US',
      '--profile-id=profile-1',
      '--zhiwen-host=http://127.0.0.1',
      '--zhiwen-port=55555'
    ]);
    const fixture = buildFixtureFromArgs(args);
    const automationConfig = toAutomationConfig(fixture);

    assert.equal(automationConfig.accountId, '1011174294820653');
    assert.equal(automationConfig.sourceType, 'adset');
    assert.equal(automationConfig.sourceId, '120999');
    assert.equal(automationConfig.zhiwenProfileId, 'profile-1');
    assert.equal(buildZhiwenBaseUrl(automationConfig), 'http://127.0.0.1:55555');
  });
}

module.exports = {
  buildAdsManagerAdSetUrl,
  buildPreview,
  parseArgs,
  toAutomationConfig
};
