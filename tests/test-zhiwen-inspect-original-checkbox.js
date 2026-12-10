const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

// 只读取 Ads Manager 复制弹窗中的 checkbox 信息，不点击“复制/发布”确认按钮。
// 用途：确认“在新广告中显示已获得的心情、评论和分享数据”这个原帖复用选项的
// DOM 标签、aria 命名和 CDP Accessibility Tree 名称，避免只按位置误判。

const DEFAULT_CONFIG = {
  zhiwenHost: 'http://127.0.0.1',
  zhiwenPort: 55555,
  zhiwenAppId: '',
  zhiwenAppSecret: '',
  zhiwenProfileId: '2068608751060201472',
  accountId: 'act_1011174294820653',
  sourceId: '120250128345180092'
};

const DUPLICATE = /^(Duplicate|Powiel|Duplikuj|复制|复制广告系列|复制广告组)$/i;

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack || error.message : String(error));
    process.exitCode = 1;
  });
}

async function main() {
  const config = parseArgs(process.argv.slice(2));
  const { browser, context, disconnect } = await openZhiwenBrowser(config);

  try {
    let page = await findAdsManagerDialogPage(context);
    if (!page && config.openDialog) {
      page = await openAdSetDuplicateDialog(context, config);
    }
    if (!page) {
      const pages = context.pages().map((candidate) => ({
        url: candidate.url(),
        title: ''
      }));
      for (const item of pages) {
        const candidate = context.pages().find((openPage) => openPage.url() === item.url);
        item.title = candidate ? await candidate.title().catch(() => '') : '';
      }
      throw new Error(`没有找到带复制弹窗的 Ads Manager 页面。当前页面：${JSON.stringify(pages, null, 2)}。可加 --open-dialog 只打开复制弹窗后再分析。`);
    }

    await page.bringToFront().catch(() => undefined);
    await page.waitForTimeout(1_000);

    const result = await inspectCheckboxes(page, context);
    const artifact = await writeArtifact(page, result);
    console.log(JSON.stringify({
      status: 'inspected-original-checkbox-candidates',
      pageUrl: result.pageUrl,
      title: result.title,
      dialogTextPreview: result.dialogTextPreview,
      matchedDomCandidates: result.domCheckboxes.filter((item) => item.matchesOriginalPostReuse),
      axCheckboxes: result.axCheckboxes,
      logPath: artifact.logPath,
      screenshotPath: artifact.screenshotPath
    }, null, 2));
  } finally {
    await Promise.resolve(disconnect()).catch(() => undefined);
    // 只断开 CDP，不调用智纹关闭/删除 Profile。
    void browser;
  }
}

function parseArgs(argv) {
  const config = { ...DEFAULT_CONFIG, openDialog: false };
  for (const arg of argv) {
    if (arg === '--open-dialog') {
      config.openDialog = true;
    } else if (arg.startsWith('--profile-id=')) {
      config.zhiwenProfileId = arg.slice('--profile-id='.length);
    } else if (arg.startsWith('--zhiwen-host=')) {
      config.zhiwenHost = arg.slice('--zhiwen-host='.length);
    } else if (arg.startsWith('--zhiwen-port=')) {
      config.zhiwenPort = Number(arg.slice('--zhiwen-port='.length));
    } else if (arg.startsWith('--account-id=')) {
      config.accountId = arg.slice('--account-id='.length);
    } else if (arg.startsWith('--adset-id=')) {
      config.sourceId = arg.slice('--adset-id='.length);
    }
  }
  return config;
}

async function findAdsManagerDialogPage(context) {
  for (const page of context.pages()) {
    if (!/adsmanager\.facebook\.com/i.test(page.url())) {
      continue;
    }
    const hasDialog = await page.getByRole('dialog').first().isVisible().catch(() => false);
    if (hasDialog) {
      return page;
    }
  }
  return null;
}

async function openAdSetDuplicateDialog(context, config) {
  const page = context.pages().find((candidate) => /adsmanager\.facebook\.com/i.test(candidate.url())) ||
    await context.newPage();
  await page.bringToFront().catch(() => undefined);
  await page.goto(buildAdsManagerAdSetUrl(config.accountId, config.sourceId), {
    waitUntil: 'domcontentloaded',
    timeout: 180_000
  });
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined);
  await page.waitForTimeout(2_000);

  const duplicateButton = await findVisible([
    page.getByRole('button', { name: DUPLICATE }),
    page.getByText(DUPLICATE, { exact: true })
  ]);
  if (!duplicateButton) {
    throw new Error('没有找到 Ads Manager 复制按钮，无法打开复制弹窗分析 checkbox。');
  }
  await duplicateButton.click({ timeout: 10_000 });
  await page.waitForTimeout(2_000);
  await page.getByRole('dialog').first().waitFor({ state: 'visible', timeout: 60_000 });
  await waitForDuplicateDialogForm(page);
  return page;
}

async function waitForDuplicateDialogForm(page) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 120_000) {
    const state = await page.evaluate(() => {
      const dialog = Array.from(document.querySelectorAll('[role="dialog"]'))
        .find((element) => {
          const style = window.getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            rect.width > 0 &&
            rect.height > 0;
        });
      if (!dialog) {
        return { ready: false, text: '', checkboxCount: 0, inputCount: 0 };
      }
      const text = (dialog.innerText || dialog.textContent || '').replace(/\s+/g, ' ').trim();
      const checkboxCount = dialog.querySelectorAll('input[type="checkbox"], [role="checkbox"]').length;
      const inputCount = dialog.querySelectorAll('input, textarea, select, [role="spinbutton"]').length;
      const loading = /正在加载|Loading|Ładowanie/i.test(text);
      return {
        ready: !loading && (checkboxCount > 0 || inputCount > 0) && text.length > 20,
        text,
        checkboxCount,
        inputCount
      };
    }).catch(() => ({ ready: false, text: '', checkboxCount: 0, inputCount: 0 }));
    if (state.ready) {
      return;
    }
    await page.waitForTimeout(1_000);
  }
  throw new Error('复制弹框一直停留在加载状态，无法分析最终 checkbox 表单。');
}

async function inspectCheckboxes(page, context) {
  const domSnapshot = await page.evaluate(() => {
    const originalPostReusePattern =
      /(existing.*(reactions|comments|shares)|istniejące.*(reakcje|komentarze|udostępnienia)|istniejace.*(reakcje|komentarze|udostepnienia)|现有.*(互动|回应|评论|分享)|心情|评论|分享|原帖|original post|social proof)/i;
    const dialog = Array.from(document.querySelectorAll('[role="dialog"]'))
      .find((element) => isVisible(element)) || document.body;
    const checkboxes = Array.from(dialog.querySelectorAll('input[type="checkbox"], [role="checkbox"]'));

    function isVisible(element) {
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        rect.width > 0 &&
        rect.height > 0;
    }

    function textOf(element) {
      return (element?.innerText || element?.textContent || '').replace(/\s+/g, ' ').trim();
    }

    function cssPath(element) {
      const parts = [];
      let current = element;
      while (current && current.nodeType === Node.ELEMENT_NODE && parts.length < 8) {
        const tag = current.tagName.toLowerCase();
        const id = current.id ? `#${current.id}` : '';
        const role = current.getAttribute('role') ? `[role="${current.getAttribute('role')}"]` : '';
        const name = current.getAttribute('name') ? `[name="${current.getAttribute('name')}"]` : '';
        parts.unshift(`${tag}${id}${role}${name}`);
        current = current.parentElement;
      }
      return parts.join(' > ');
    }

    function labelledByText(element) {
      return (element.getAttribute('aria-labelledby') || '')
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => textOf(document.getElementById(id)))
        .join(' ');
    }

    function referencedElements(element, attributeName) {
      return (element.getAttribute(attributeName) || '')
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => {
          const target = document.getElementById(id);
          return target
            ? {
                id,
                tagName: target.tagName.toLowerCase(),
                role: target.getAttribute('role') || '',
                className: String(target.getAttribute('class') || '').slice(0, 300),
                text: textOf(target),
                outerHTML: target.outerHTML.slice(0, 800)
              }
            : { id, missing: true };
        });
    }

    function labelElementText(element) {
      if (element instanceof HTMLInputElement && element.labels) {
        return Array.from(element.labels).map((label) => textOf(label)).join(' ');
      }
      return textOf(element.closest('label'));
    }

    function candidateText(element) {
      const row = element.closest('label, div[role="checkbox"], div, li');
      const values = [
        element.getAttribute('aria-label') || '',
        element.getAttribute('title') || '',
        labelledByText(element),
        labelElementText(element),
        textOf(row),
        textOf(element.parentElement)
      ].filter(Boolean);
      return Array.from(new Set(values)).join(' | ');
    }

      return {
      dialogTextPreview: textOf(dialog).slice(0, 500),
      checkboxes: checkboxes.map((element, index) => {
        const rect = element.getBoundingClientRect();
        const text = candidateText(element);
        return {
          index,
          tagName: element.tagName.toLowerCase(),
          type: element instanceof HTMLInputElement ? element.type : element.getAttribute('type') || '',
          role: element.getAttribute('role') || '',
          id: element.id || '',
          nameAttribute: element.getAttribute('name') || '',
          ariaLabel: element.getAttribute('aria-label') || '',
          ariaLabelledBy: element.getAttribute('aria-labelledby') || '',
          ariaDescribedBy: element.getAttribute('aria-describedby') || '',
          title: element.getAttribute('title') || '',
          checked: element instanceof HTMLInputElement
            ? element.checked
            : element.getAttribute('aria-checked') === 'true',
          disabled: element instanceof HTMLInputElement
            ? element.disabled
            : element.getAttribute('aria-disabled') === 'true',
          visible: isVisible(element),
          box: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height)
          },
          candidateText: text,
          labelledByElements: referencedElements(element, 'aria-labelledby'),
          describedByElements: referencedElements(element, 'aria-describedby'),
          closestLabelHTML: (element.closest('label')?.outerHTML || '').slice(0, 1200),
          nearestContainerHTML: (element.closest('label, div[role="checkbox"], div, li')?.outerHTML || '').slice(0, 1200),
          matchesOriginalPostReuse: originalPostReusePattern.test(text),
          cssPath: cssPath(element),
          outerHTML: element.outerHTML.slice(0, 800)
        };
      })
    };
  });

  const axCheckboxes = await readAccessibilityCheckboxes(page, context);
  return {
    pageUrl: page.url(),
    title: await page.title().catch(() => ''),
    dialogTextPreview: domSnapshot.dialogTextPreview,
    domCheckboxes: domSnapshot.checkboxes,
    axCheckboxes
  };
}

async function readAccessibilityCheckboxes(page, context) {
  const client = await context.newCDPSession(page);
  const tree = await client.send('Accessibility.getFullAXTree').catch(() => ({ nodes: [] }));
  const checkboxNodes = (tree.nodes || []).filter((node) => {
    const role = String(node.role?.value || node.role || '').toLowerCase();
    return role.includes('checkbox');
  });

  return checkboxNodes.map((node, index) => ({
    index,
    nodeId: node.nodeId,
    backendDOMNodeId: node.backendDOMNodeId,
    role: node.role?.value || '',
    name: node.name?.value || '',
    description: node.description?.value || '',
    value: node.value?.value || '',
    checked: readAxProperty(node, 'checked'),
    disabled: readAxProperty(node, 'disabled'),
    focusable: readAxProperty(node, 'focusable'),
    ignored: node.ignored === true,
    ignoredReasons: (node.ignoredReasons || []).map((reason) => `${reason.name}:${reason.value?.value ?? ''}`)
  }));
}

function readAxProperty(node, propertyName) {
  const found = (node.properties || []).find((property) => property.name === propertyName);
  return found ? found.value?.value ?? found.value?.type ?? '' : '';
}

async function writeArtifact(page, result) {
  const logDir = path.join(__dirname, 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const logPath = path.join(logDir, `zhiwen-original-checkbox-inspect-${stamp}.json`);
  fs.writeFileSync(logPath, JSON.stringify({
    ...result,
    writtenAt: new Date().toISOString()
  }, null, 2), 'utf8');

  const screenshotPath = path.join(logDir, `zhiwen-original-checkbox-inspect-${stamp}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => undefined);
  return { logPath, screenshotPath };
}

async function openZhiwenBrowser(config) {
  const health = await postZhiwen(config, '/health', {});
  if (health.success !== true) {
    throw new Error(health.msg || '智纹浏览器客户端未就绪');
  }

  const opened = await postZhiwen(config, '/browser/open', {
    id: config.zhiwenProfileId
  });
  if (opened.success !== true || (opened.code !== undefined && opened.code !== 200)) {
    throw new Error(opened.msg || '打开智纹浏览器 Profile 失败');
  }

  const debuggerAddress = readDebuggerAddress(opened);
  if (!debuggerAddress) {
    throw new Error('智纹浏览器未返回 CDP 调试地址');
  }

  const { chromium } = loadPlaywright();
  const browser = await chromium.connectOverCDP(normalizeDebuggerAddress(debuggerAddress));
  const context = browser.contexts()[0];
  if (!context) {
    await browser.close();
    throw new Error('智纹浏览器没有可复用的默认上下文');
  }

  return {
    browser,
    context,
    disconnect: () => browser.close()
  };
}

async function postZhiwen(config, route, payload) {
  const response = await fetch(`${buildZhiwenBaseUrl(config)}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      ...buildSignaturePayload(config.zhiwenAppId, config.zhiwenAppSecret)
    })
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.msg || `智纹浏览器请求失败：HTTP ${response.status}`);
  }
  return body;
}

function buildAdsManagerAdSetUrl(accountId, sourceAdSetId) {
  const url = new URL('https://adsmanager.facebook.com/adsmanager/manage/adsets');
  url.searchParams.set('act', String(accountId).replace(/^act_/, ''));
  url.searchParams.set('selected_adset_ids', sourceAdSetId);
  return url.toString();
}

function buildZhiwenBaseUrl(config) {
  const host = /^https?:\/\//i.test(config.zhiwenHost)
    ? config.zhiwenHost
    : `http://${config.zhiwenHost}`;
  return `${host.replace(/\/+$/, '')}:${config.zhiwenPort}`;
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

async function findVisible(locators) {
  for (const locator of locators) {
    const count = await locator.count().catch(() => 0);
    for (let index = 0; index < count; index += 1) {
      const candidate = locator.nth(index);
      if (await candidate.isVisible().catch(() => false)) {
        return candidate;
      }
    }
  }
  return null;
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
