const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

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
  dryRun: config.mode !== 'execute',
  warning: config.mode === 'execute'
    ? 'This project automation can publish a paused campaign. Confirm manually before executing.'
    : 'Dry run only. No browser connection, no Facebook changes, no campaign creation.',
  adsManagerUrl,
  automationConfig,
  plannedTask
};

console.log(JSON.stringify(preview, null, 2));

if (args.writePreview) {
  const previewPath = path.join(__dirname, 'test-zhiwen-campaign-copy.preview.json');
  fs.writeFileSync(previewPath, `${JSON.stringify(preview, null, 2)}\n`, 'utf8');
  console.log(`Preview written: ${previewPath}`);
}

if (args.browserDraft) {
  runBrowserDraft(automationConfig, plannedTask).catch((error) => {
    console.error(`Browser draft failed: ${error.message}`);
    process.exitCode = 1;
  });
} else if (config.mode === 'execute') {
  throw new Error('Config mode is execute, but this script only runs browser automation with --browser-draft.');
} else {
  console.log('Dry run complete. Add --browser-draft to open Zhiwen and configure the Ads Manager draft without publishing.');
}

function parseArgs(argv) {
  const parsed = {
    browserDraft: false,
    writePreview: false,
    configPath: ''
  };

  for (const arg of argv) {
    if (arg === '--browser-draft') {
      parsed.browserDraft = true;
    } else if (arg === '--write-preview') {
      parsed.writePreview = true;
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
    throw new Error('Refusing config: operation.publish must be false for this reusable test fixture.');
  }
}

async function runBrowserDraft(automationConfig, plannedTask) {
  assertNoPublishAllowed(config);

  const { PlaywrightAdsManagerCampaignDriver } = require('../dist/main/main/services/playwrightAdsManagerCampaignDriver.js');

  console.log('Opening Zhiwen browser profile...');
  const connection = await openZhiwenBrowser(automationConfig);

  try {
    const page = connection.page;
    const driver = new PlaywrightAdsManagerCampaignDriver(page);

    console.log('Opening Ads Manager selected campaign...');
    await driver.openCampaign(automationConfig.accountId, automationConfig.sourceId);
    await driver.assertReady();

    console.log('Starting duplicate flow...');
    await driver.startDuplicate();
    await driver.setDuplicateCount(1);
    await disableOriginalPostReuseIfAvailable(driver);
    await driver.confirmDuplicate();

    console.log('Configuring draft: budget, location, start time, paused status...');
    await driver.configureDraft(plannedTask);
    await page.waitForTimeout(1_000);

    const artifact = await writeBrowserDraftArtifact(page, automationConfig);
    console.log(JSON.stringify({
      status: 'draft-configured',
      published: false,
      currentUrl: page.url(),
      screenshotPath: artifact.screenshotPath
    }, null, 2));
  } finally {
    await Promise.resolve(connection.disconnect()).catch(() => undefined);
    console.log('Disconnected CDP. Zhiwen profile was not closed by this script.');
  }
}

async function disableOriginalPostReuseIfAvailable(driver) {
  try {
    await driver.disableOriginalPostReuse();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/复用原帖|现有互动|original post|social proof/i.test(message)) {
      console.warn(`Warning: ${message}`);
      console.warn('Continuing because this browser-draft runner never clicks Publish.');
      return;
    }
    throw error;
  }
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

function assertNoPublishAllowed(value) {
  if (value.operation.publish !== false) {
    throw new Error('Refusing to run browser draft: operation.publish must be false.');
  }
  if (value.operation.initialStatus !== 'PAUSED') {
    throw new Error('Refusing to run browser draft: operation.initialStatus must be PAUSED.');
  }
}

async function writeBrowserDraftArtifact(page, automationConfig) {
  const logDir = path.join(__dirname, 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const screenshotPath = path.join(
    logDir,
    `zhiwen-campaign-draft-${automationConfig.sourceId}-${stamp}.png`
  );
  await page.screenshot({ path: screenshotPath, fullPage: true });
  return { screenshotPath };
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
    createRules: value.operation.createRules === true,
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
    id: 'test-task-1',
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
