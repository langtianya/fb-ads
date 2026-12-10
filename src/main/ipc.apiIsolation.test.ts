import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ipcSource = readFileSync(new URL('./ipc.ts', import.meta.url), 'utf8');
const metaApiModuleSources = readTypeScriptSourcesRecursively(
  new URL('./services/metaApi/', import.meta.url)
);
const facebookOAuthSource = readFileSync(
  new URL('./services/facebookOAuth.ts', import.meta.url),
  'utf8'
);
const businessHookSource = readFileSync(
  new URL('../renderer/hooks/useBusinesses.ts', import.meta.url),
  'utf8'
);
const businessPanelSource = readFileSync(
  new URL('../renderer/features/business/BusinessAssetsPanel.tsx', import.meta.url),
  'utf8'
);
const pageHookSource = readFileSync(
  new URL('../renderer/hooks/usePages.ts', import.meta.url),
  'utf8'
);
const pagePanelSource = readFileSync(
  new URL('../renderer/features/pages/PageAssetsPanel.tsx', import.meta.url),
  'utf8'
);

const browserRuntimePattern =
  /\b(?:ZhiwenBrowserClient|executeBrowserTasks|executeByMode|adsManagerBrowserExecutor|playwrightAdsManager|adsManagerPlaywright)\b|from ['"]playwright['"]/;

describe('Meta API runtime isolation', () => {
  it('keeps Meta API and OAuth modules independent from browser automation runtimes', () => {
    for (const source of [
      ...metaApiModuleSources,
      facebookOAuthSource,
      businessHookSource,
      businessPanelSource,
      pageHookSource,
      pagePanelSource
    ]) {
      expect(source).not.toMatch(browserRuntimePattern);
    }
  });

  it('keeps the transport on individual Graph requests without Batch API coupling', () => {
    const transportSource = readFileSync(
      new URL('./services/metaApi/metaGraphTransport.ts', import.meta.url),
      'utf8'
    );

    expect(transportSource).not.toMatch(/\bbatch\b|\?batch=|\/batch/i);
  });

  it.each([
    'automation:list-ad-accounts',
    'automation:get-ad-account-asset-summary',
    'automation:get-ad-account-asset-summaries',
    'automation:list-businesses',
    'automation:list-pages',
    'automation:get-page-details',
    'automation:list-source-objects'
  ])('routes %s directly to the Meta API runtime', (channel) => {
    const handler = extractIpcHandler(channel);

    expect(handler).toContain('metaApiRuntime');
    expect(handler).not.toMatch(browserRuntimePattern);
    expect(handler).not.toContain('inspectCreateAdSource');
  });

  it('executes only through the Meta API runtime', () => {
    const handler = extractIpcHandler('automation:execute');
    expect(handler).toContain('executeMetaApiTasks');
    expect(handler).toContain("metaApiRuntime.run('execution'");
    expect(ipcSource).not.toMatch(browserRuntimePattern);
    expect(ipcSource).not.toContain("'automation:inspect-create-ad-source'");
  });

  it('holds the Meta API activity lock for the complete asset-summary batch', () => {
    const handler = extractIpcHandler('automation:get-ad-account-asset-summaries');
    const begin = handler.indexOf("metaApiRuntime.run('asset-summary'");
    const loop = handler.indexOf('for (const [index, accountId] of accountIds.entries())');
    const end = handler.lastIndexOf('});');

    expect(begin).toBeGreaterThanOrEqual(0);
    expect(loop).toBeGreaterThan(begin);
    expect(end).toBeGreaterThan(loop);
    expect(handler.match(/metaApiRuntime\.run\('asset-summary'/g)).toHaveLength(1);
  });
});

function readTypeScriptSourcesRecursively(directory: URL): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), directory);
    if (entry.isDirectory()) {
      return readTypeScriptSourcesRecursively(url);
    }
    return entry.name.endsWith('.ts') ? [readFileSync(url, 'utf8')] : [];
  });
}

function extractIpcHandler(channel: string): string {
  const channelIndex = ipcSource.indexOf(`'${channel}'`);
  expect(channelIndex).toBeGreaterThanOrEqual(0);

  const handlerStart = ipcSource.lastIndexOf('handle(', channelIndex);
  const nextHandlerStart = ipcSource.indexOf('\n  handle(', channelIndex + channel.length);
  expect(handlerStart).toBeGreaterThanOrEqual(0);

  return ipcSource.slice(
    handlerStart,
    nextHandlerStart >= 0 ? nextHandlerStart : ipcSource.length
  );
}
