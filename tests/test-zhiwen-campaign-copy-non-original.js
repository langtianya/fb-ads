const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const {
  compareRegionToCountry,
  pickRegionTextCandidate
} = require('./test-zhiwen-region-check');
const {
  findOriginalPostReuseCheckbox
} = require('./test-zhiwen-duplicate-dialog-checkbox');

// 严格“非原帖”测试脚本。
// - 通过智纹 API 打开 Profile，再用 Playwright connectOverCDP 接管浏览器。
// - 只复制到草稿，读取原广告继承到草稿里的地区，并和配置里的目标地区对比。
// - 地区只检测，不修改；如果原地区和目标地区不一致，写日志、截图并退出。
// - 绝不点击“发布”；配置文件里的 operation.publish 必须是 false。
// - “非原帖”优先按 checkbox 的可访问名称/label 识别；语言未覆盖时只接受唯一已勾选候选。
// - 找不到明确的原帖互动 checkbox 就停止，绝不按位置猜测。
// - 每个关键步骤之间都会随机等待，既等 Ads Manager 网络加载，也让操作节奏接近人工。

const HUMAN_DELAY_MIN_MS = 1_500;
const HUMAN_DELAY_MAX_MS = 3_500;

const args = parseArgs(process.argv.slice(2));
const configPath = args.configPath || path.join(__dirname, 'test-zhiwen-campaign-copy.config.json');
const config = readJson(configPath);

validateConfig(config);

const automationConfig = toAutomationConfig(config);
const plannedTask = toPlannedTask(config);
const adsManagerUrl = buildAdsManagerCampaignUrl(
  automationConfig.accountId,
  automationConfig.sourceId
);

const preview = {
  strictNonOriginal: true,
  dryRun: !args.browserNonOriginal,
  warning: args.browserNonOriginal
    ? 'Browser automation will stop before Publish. It exits if non-original-post mode cannot be confirmed or inherited region differs from config.'
    : 'Dry run only. Add --browser-non-original to operate Zhiwen browser without publishing.',
  adsManagerUrl,
  automationConfig,
  plannedTask
};

console.log(JSON.stringify(preview, null, 2));

if (!args.browserNonOriginal) {
  console.log('Dry run complete. Add --browser-non-original to run strict non-original browser automation.');
} else {
  runStrictNonOriginalDraft(automationConfig, plannedTask).catch((error) => {
    console.error(`Strict non-original draft failed: ${error.message}`);
    process.exitCode = 1;
  });
}

function parseArgs(argv) {
  const parsed = {
    browserNonOriginal: false,
    configPath: ''
  };

  for (const arg of argv) {
    if (arg === '--browser-non-original') {
      parsed.browserNonOriginal = true;
    } else if (!arg.startsWith('--') && !parsed.configPath) {
      parsed.configPath = path.resolve(arg);
    }
  }

  return parsed;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function validateConfig(value) {
  const required = [
    ['operation.sourceCampaignId', value.operation && value.operation.sourceCampaignId],
    ['browser.profileId', value.browser && value.browser.profileId],
    ['account.id', value.account && value.account.id],
    ['budget.amount', value.budget && value.budget.amount],
    ['budget.currency', value.budget && value.budget.currency],
    ['delivery.country', value.delivery && value.delivery.country],
    ['delivery.timezone', value.delivery && value.delivery.timezone],
    ['delivery.startTime', value.delivery && value.delivery.startTime]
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

async function runStrictNonOriginalDraft(automationConfig, plannedTask) {
  const { PlaywrightAdsManagerCampaignDriver } = require('../dist/main/main/services/playwrightAdsManagerCampaignDriver.js');

  console.log('Opening Zhiwen browser profile...');
  const connection = await openZhiwenBrowser(automationConfig);

  try {
    const page = connection.page;
    const driver = new PlaywrightAdsManagerCampaignDriver(page);

    console.log('Opening Ads Manager selected campaign...');
    await humanDelay(page, 'before opening Ads Manager');
    await driver.openCampaign(automationConfig.accountId, automationConfig.sourceId);
    await waitForAdsManagerSettled(page, 'after opening Ads Manager');
    await driver.assertReady();

    console.log('Starting duplicate flow...');
    await humanDelay(page, 'before duplicate');
    await driver.startDuplicate();
    await waitForAdsManagerSettled(page, 'after duplicate dialog opens');
    await driver.setDuplicateCount(1);
    await humanDelay(page, 'after duplicate count');

    console.log('Confirming strict non-original-post mode...');
    await disableOriginalPostReuseOrStop(driver, page, automationConfig);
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
        status: 'region-mismatch-stopped',
        published: false,
        sourceCampaignId: automationConfig.sourceId,
        expectedCountry: automationConfig.country,
        expectedLabels: regionCheck.expectedLabels,
        matchedLabels: regionCheck.matchedLabels,
        detectedRegionText: regionCheck.detectedRegionText,
        reason: regionCheck.reason,
        currentUrl: page.url()
      });
      console.log(JSON.stringify({
        status: 'region-mismatch-stopped',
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
      status: 'region-matched-stopped-before-publish',
      published: false,
      sourceCampaignId: automationConfig.sourceId,
      expectedCountry: automationConfig.country,
      detectedRegionText: regionCheck.detectedRegionText,
      reason: regionCheck.reason,
      currentUrl: page.url()
    });
    console.log(JSON.stringify({
      status: 'region-matched-stopped-before-publish',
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

async function openAdSetEditorForRegionRead(driver, page, automationConfig) {
  // 地区在广告组层级。这里仅打开广告组编辑器用于读取，不点击地区控件、不输入、不删除。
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
    status: 'region-check',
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
  // 这里按弹窗结构关闭右上角按钮，不依赖“确定/关闭”等语言文案。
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

async function disableOriginalPostReuseOrStop(driver, page, automationConfig) {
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

async function writeBrowserArtifact(page, automationConfig, label, logPayload) {
  const logDir = path.join(__dirname, 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const screenshotPath = path.join(
    logDir,
    `zhiwen-campaign-non-original-${label}-${automationConfig.sourceId}-${stamp}.png`
  );
  await page.screenshot({ path: screenshotPath, fullPage: true });

  let logPath = '';
  if (logPayload) {
    logPath = path.join(
      logDir,
      `zhiwen-campaign-non-original-${label}-${automationConfig.sourceId}-${stamp}.json`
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
  const sourceId = value.operation.sourceCampaignId;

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
    sourceType: value.operation.sourceType || 'campaign',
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
    budget: value.budget.amount,
    currency: value.budget.currency,
    country: value.delivery.country,
    startTime: value.delivery.startTime,
    timezone: value.delivery.timezone,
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
  const sourceId = value.operation.sourceCampaignId;

  return {
    id: 'test-task-non-original-1',
    index: 1,
    sourceType: value.operation.sourceType || 'campaign',
    sourceName: '',
    sourceId,
    accountId,
    pageId: '',
    keepSocialProof: false,
    enableAdvancedCreativeEnhancements: true,
    enableRequiredCreativeEnhancements: true,
    deepCopy: false,
    budget: value.budget.amount,
    currency: value.budget.currency,
    country: value.delivery.country,
    scheduledStartTime: value.delivery.startTime,
    timezone: value.delivery.timezone,
    initialStatus: value.operation.initialStatus || 'PAUSED',
    ruleTemplateId: '',
    status: 'pending'
  };
}

function buildAdsManagerCampaignUrl(accountId, sourceId) {
  const url = new URL('https://adsmanager.facebook.com/adsmanager/manage/campaigns');
  url.searchParams.set('act', accountId.replace(/^act_/, ''));
  url.searchParams.set('selected_campaign_ids', sourceId);
  return url.toString();
}
