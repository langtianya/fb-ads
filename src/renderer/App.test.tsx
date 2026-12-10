import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { defaultAutomationConfig } from '../shared/defaultConfig.js';
import App, {
  AccountSummaryPanel,
  SourceMappingEditor,
  WorkspacePanelFrame,
  formatAdAccountLabel,
  formatAdAccountPickerLabel,
  formatAdAccountQueryLogMessage,
  formatExecutionLogMessage,
  formatProxyQueryLogMessage,
  formatSourceObjectQueryLogMessage,
  normalizeManualAdAccountId,
  normalizeManualSourceObjectId,
  resolveNextAccountSelection,

  translateRendererStatus
} from './App.js';
import { CopyObjectControls } from './features/copy/CopyObjectControls.js';

describe('App', () => {
  it('translates execution totals without treating a zero failed count as an operation failure', () => {
    const translate = ((key: string, options?: Record<string, string | number>) => {
      if (key === 'status.executionSummary') {
        return `Completed: ${options?.success} succeeded, ${options?.failed} failed, ${options?.skipped} skipped`;
      }
      if (key === 'status.executionSummaryWithPartial') {
        return `Completed: ${options?.success} succeeded, ${options?.failed} failed, ${options?.skipped} skipped, ${options?.partialSuccess} created and needs attention`;
      }
      return key;
    }) as TFunction;

    expect(translateRendererStatus('执行完成：成功 1，失败 0，跳过 0', translate))
      .toBe('Completed: 1 succeeded, 0 failed, 0 skipped');
    expect(translateRendererStatus('执行完成：成功 1，失败 2，跳过 3', translate))
      .toBe('Completed: 1 succeeded, 2 failed, 3 skipped');
    expect(translateRendererStatus('执行完成：成功 1，失败 0，跳过 0，已创建待处理 2', translate))
      .toBe('Completed: 1 succeeded, 0 failed, 0 skipped, 2 created and needs attention');
  });

  it('keeps the Business review flow isolated from automatic ad-account reads after authorization', () => {
    const authorizationSource = readFileSync(new URL('./hooks/useFacebookAuthorization.ts', import.meta.url), 'utf8');

    expect(authorizationSource).not.toContain('await listAdAccounts');
    expect(authorizationSource).not.toContain('listAdAccounts(configOverride');
  });

  it('does not pass React click events as the ad account query config', () => {
    const source = readFileSync(new URL('./features/cockpit/CockpitPanel.tsx', import.meta.url), 'utf8');

    expect(source).toContain('onQuery={() => {');
    expect(source).toContain('void listAdAccounts().then(accounts => {');
    expect(source).not.toContain('onQuery={listAdAccounts}');
  });

  it('uses target asset queries without a source recognition bridge', () => {
    const cockpit = readFileSync(new URL('./features/cockpit/CockpitPanel.tsx', import.meta.url), 'utf8');
    const preload = readFileSync(new URL('../preload/preload.ts', import.meta.url), 'utf8');
    expect(cockpit).toContain('window.fbAdsAutomation.listCreateAdApiAssets(config)');
    expect(preload).not.toContain('inspectCreateAdApiSource');
    expect(cockpit).not.toContain('sourceCampaignId');
  });

  it('shows web login, device, and Access Token authorization modes without exposing Meta App credentials', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('授权方式');
    expect(html.indexOf('网页登录授权')).toBeLessThan(html.indexOf('设备授权'));
    expect(html.indexOf('设备授权')).toBeLessThan(html.indexOf('Access Token'));
    expect(html).toContain('设备授权');
    expect(html).toContain('授权状态：未连接');
    expect(html).not.toContain('使用 Meta App 登录');
    expect(html).not.toContain('过期时间');

    const authCard = extractHtmlSection(html, 'facebook-authorization-card');
    expect(authCard).not.toContain('App ID');
    expect(authCard).not.toContain('App Secret');
  });

  it('shows the proxy password value by default', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('<label class="field"><span>代理密码</span><input type="text"');
  });

  it('renders config profile controls', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('<span>配置档案</span>');
    expect(html).toContain('保存</button>');
  });

  it('orders the left configuration sections by setup flow', () => {
    const html = renderToStaticMarkup(<App />);

    expectLabelsInOrder(html, [
      '<h2>执行模式</h2>',
      '<h2>Meta marketing API</h2>',
      '<h2>Excel 批量创建</h2>',
      '<h2>广告账户</h2>',
      '<h2>创建广告</h2>',
      '<h2>网络代理</h2>'
    ]);
    expect(html).not.toContain('<h2>智纹浏览器</h2>');
    expect(html).not.toContain('<h2>Meta marketing API 与账号</h2>');
  });

  it('defaults to creation with an Excel import entry', () => {
    const initialHtml = renderToStaticMarkup(<App />);
    for (const name of ['新互动广告系列', '新互动广告组', '新互动广告']) {
      expect(initialHtml).toContain(`value="${name}"`);
    }
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('查询</button>');
    expect(html).toContain('<option value="create-ad" selected="">创建广告</option>');
    expect(html).toContain('导入 Excel</button>');
    expect(html).not.toContain('placeholder="手动添加账号"');
    expect(html).not.toContain('act_123456789');
  });

  it('only accepts plain numeric manual ad account IDs', () => {
    expect(normalizeManualAdAccountId('1517747736115045')).toBe('act_1517747736115045');
    expect(normalizeManualAdAccountId(' 1517747736115045 ')).toBe('act_1517747736115045');
    expect(normalizeManualAdAccountId('act_1517747736115045')).toBe('');
    expect(normalizeManualAdAccountId('act=1517747736115045')).toBe('');
    expect(normalizeManualAdAccountId('https://adsmanager.facebook.com/?act=1517747736115045')).toBe('');
    expect(normalizeManualAdAccountId('1517747736115045,151')).toBe('');
    expect(normalizeManualAdAccountId('abc1517747736115045')).toBe('');
  });

  it('hides manual source object input in Meta API mode', () => {
    const html = renderToStaticMarkup(
      <SourceMappingEditor
        accounts={[{ id: 'act_1517747736115045', name: 'API 查询账户' }]}
        selectedIds={['act_1517747736115045']}
        sourceObjectsByAccount={{}}
        config={{
          ...defaultAppConfigForTest(),
          accountId: 'act_1517747736115045',
          targetAccountIds: ['act_1517747736115045']
        }}
        onChange={() => undefined}
        onQuery={() => undefined}
        busy={false}
      />
    );

    expect(html).not.toContain('placeholder="手动添加复制对象"');
    expect(html).toContain('<span>源对象</span><select');
    expect(html).toContain('未查询源对象');
  });

  it('only accepts plain numeric manual source object IDs', () => {
    expect(normalizeManualSourceObjectId('120250128345180092')).toBe('120250128345180092');
    expect(normalizeManualSourceObjectId(' 120250128345180092 ')).toBe('120250128345180092');
    expect(normalizeManualSourceObjectId('act_120250128345180092')).toBe('');
    expect(normalizeManualSourceObjectId('selected_adset_ids=120250128345180092')).toBe('');
    expect(normalizeManualSourceObjectId('120250128345180092,120')).toBe('');
    expect(normalizeManualSourceObjectId('abc120250128345180092')).toBe('');
  });

  it('renders proxy type choices and an empty proxy port by default', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('class="proxy-panel"');
    expect(html).toContain('class="proxy-top-row"');
    expect(html).toContain('<span>代理类型</span>');
    expect(html).toContain('检测</button>');
    expect(html).toContain('未检测');
    expect(html).toContain('proxy-latency-text-row');
    expect(html).toContain('<option value="none" selected="">无代理</option>');
    expect(html).toContain('<option value="http">HTTP</option>');
    expect(html).toContain('<option value="https">HTTPS</option>');
    expect(html).toContain('<option value="socks5">SOCKS5</option>');
    expect(html).toContain('<label class="field"><span>代理端口</span><input type="number" value=""/></label>');
    expect(html).not.toContain('启用 HTTP 代理');
  });

  it('renders initial status choices in Chinese while keeping Meta status values', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('<span>初始状态</span>');
    expect(html).toContain('<option value="PAUSED">暂停</option>');
    expect(html).toContain('<option value="ACTIVE" selected="">启用</option>');
  });

  it('renders API version as a single-option dropdown for future compatibility', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('<span>API 版本</span><select><option value="v25.0" selected="">v25.0</option></select>');
    expect(html).not.toContain('主页 ID');
    expect(html).not.toContain('<span>API 版本</span><input');
  });

  it('renders campaign, ad set, and ad name inputs for campaign copy mode', () => {
    const html = renderToStaticMarkup(
      <CopyObjectControls
        config={defaultAutomationConfig()}
        onSourceTypeChange={() => undefined}
        onInitialStatusChange={() => undefined}
        onCopyCountChange={() => undefined}
        onCopyInteractionModeChange={() => undefined}
        onNameChange={() => undefined}
        onCreativeEnhancementsChange={() => undefined}
      />
    );

    expect(html).toContain('<span>广告系列名称</span>');
    expect(html).toContain('<span>广告组名称</span>');
    expect(html).toContain('<span>广告名称</span>');
  });

  it('hides the campaign name input when ad set copy mode is selected', () => {
    const html = renderToStaticMarkup(
      <CopyObjectControls
        config={{ ...defaultAutomationConfig(), sourceType: 'adset' }}
        onSourceTypeChange={() => undefined}
        onInitialStatusChange={() => undefined}
        onCopyCountChange={() => undefined}
        onCopyInteractionModeChange={() => undefined}
        onNameChange={() => undefined}
        onCreativeEnhancementsChange={() => undefined}
      />
    );

    expect(html).not.toContain('<span>广告系列名称</span>');
    expect(html).toContain('<span>广告组名称</span>');
    expect(html).toContain('<span>广告名称</span>');
  });

  it('places original-post before the business copy level selector', () => {
    const html = renderToStaticMarkup(<CopyObjectControls config={defaultAutomationConfig()}
      onSourceTypeChange={() => undefined} onInitialStatusChange={() => undefined}
      onCopyCountChange={() => undefined} onCopyInteractionModeChange={() => undefined}
      onNameChange={() => undefined} onCreativeEnhancementsChange={() => undefined} />);
    const originalPostIndex = html.indexOf('<option value="original-post" selected="">原帖</option>');
    const copyLevelIndex = html.indexOf('<span>层级</span>');

    expect(originalPostIndex).toBeGreaterThan(-1);
    expect(copyLevelIndex).toBeGreaterThan(-1);
    expect(copyLevelIndex).toBeLessThan(originalPostIndex);
    expect(html).toContain('<option value="campaign" selected="">广告系列</option>');
    expect(html).toContain('<option value="adset">广告组</option>');
    expect(html).not.toContain('<span>源类型</span>');
  });

  it('keeps ad account picker labels compact', () => {
    expect(
      formatAdAccountPickerLabel({
        id: 'act_795152830023077',
        name: 'Defend The Cubes-F3',
        account_status: 1,
        campaignCount: 4,
        campaignNames: ['新互动广告系列'],
        adsetCount: 3,
        adsetNames: ['新互动广告组'],
        adCount: 2,
        adNames: ['新互动广告']
      })
    ).toBe('Defend The Cubes-F3 / act_795152830023077');
  });

  it('formats ad account summary text with object counts and names', () => {
    expect(
      formatAdAccountLabel({
        id: 'act_795152830023077',
        name: 'Defend The Cubes-F3',
        account_status: 1,
        campaignCount: 4,
        campaignNames: ['新互动广告系列'],
        adsetCount: 3,
        adsetNames: ['新互动广告组'],
        adCount: 2,
        adNames: ['新互动广告']
      })
    ).toBe(
      'Defend The Cubes-F3 / act_795152830023077 / 广告系列 4：新互动广告系列 / 广告组 3：新互动广告组 / 广告 2：新互动广告'
    );
  });

  it('renders ad account details in the right workspace summary', () => {
    const html = renderToStaticMarkup(
      <AccountSummaryPanel
        accounts={[
          {
            id: 'act_795152830023077',
            name: 'Defend The Cubes-F3',
            account_status: 1,
            campaignCount: 4,
            campaignNames: ['新互动广告系列'],
            adsetCount: 3,
            adsetNames: ['新互动广告组'],
            adCount: 2,
            adNames: ['新互动广告']
          }
        ]}
        selectedIds={['act_795152830023077']}
      />
    );

    expect(html).toContain('广告账户');
    expect(html).not.toContain('广告账户概览');
    expect(html).toContain('Defend The Cubes-F3');
    expect(html).toContain('广告系列');
    expect(html).toContain('广告组');
    expect(html).toContain('4');
    expect(html).toContain('新互动广告组');
    expect(html).toContain('已选');
  });

  it('selects the first returned account without waiting for asset summaries', () => {
    expect(
      resolveNextAccountSelection(
        [
          { id: 'act_empty', name: '空账户', account_status: 1, campaignCount: 0, adsetCount: 0, adCount: 0 },
          { id: 'act_ready', name: '有广告账户', account_status: 1, campaignCount: 4, adsetCount: 3, adCount: 2 }
        ],
        []
      )
    ).toEqual(['act_empty']);
  });

  it('does not render source object fields before an account is selected', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).not.toContain('查询源对象</button>');
    expect(html).not.toContain('选择广告账户后填写源对象');
    expect(html).not.toContain('<span>源对象名称</span>');
    expect(html).not.toContain('<span>源对象 ID</span>');
  });

  it('shows the global execution mode while hiding simulation controls', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('执行模式');
    expect(html).not.toContain('模拟');
    expect(html).not.toContain('真实执行');
  });

  it('renders export as the only result export action', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('导出</button>');
    expect(html).not.toContain('导出 XLSX');
    expect(html).not.toContain('导出 CSV');
    expect(html).not.toContain('导出 JSON');
  });

  it('renders rules between results and API in the workspace tabs', () => {
    const html = renderToStaticMarkup(<App />);
    const tabListStart = html.indexOf('<div class="tabs" role="tablist">');
    const tabListEnd = html.indexOf('</div>', tabListStart);
    const tabListHtml = html.slice(tabListStart, tabListEnd);

    expect(tabListStart).toBeGreaterThan(-1);
    expect(tabListHtml.indexOf('预览</button>')).toBeLessThan(tabListHtml.indexOf('日志</button>'));
    expect(tabListHtml.indexOf('日志</button>')).toBeLessThan(tabListHtml.indexOf('结果</button>'));
    expect(tabListHtml.indexOf('结果</button>')).toBeLessThan(tabListHtml.indexOf('自动规则</button>'));
    expect(tabListHtml.indexOf('自动规则</button>')).toBeLessThan(tabListHtml.indexOf('API</button>'));
    expect(tabListHtml.indexOf('API</button>')).toBeLessThan(tabListHtml.indexOf('广告账户</button>'));
    expect(html).not.toContain('account-overview-toggle');
  });

  it('places the account overview inside the preview content body when it is open', () => {
    const html = renderToStaticMarkup(
      <WorkspacePanelFrame
        accounts={[
          {
            id: 'act_795152830023077',
            name: 'Defend The Cubes-F3',
            account_status: 1,
            campaignCount: 3,
            campaignNames: ['新互动广告系列'],
            adsetCount: 2,
            adsetNames: ['新互动广告组'],
            adCount: 2,
            adNames: ['新互动广告']
          }
        ]}
        selectedIds={['act_795152830023077']}
        showAccountOverview={true}
        bodyClassName="empty-state"
      >
        <span>尚未生成预览</span>
      </WorkspacePanelFrame>
    );

    const bodyIndex = html.indexOf('workspace-content-body account-overview-body');
    const summaryIndex = html.indexOf('account-summary-panel');

    expect(bodyIndex).toBeGreaterThan(-1);
    expect(summaryIndex).toBeGreaterThan(bodyIndex);
    expect(html).not.toContain('尚未生成预览');
  });

  it('disables execution until a source object is selected', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('<button class="primary" disabled="">开始</button>');
  });

  it('renders a directly usable automated rule preset dropdown', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('<span>已保存规则</span>');
    expect(html).toContain('新建规则');
    expect(html).toContain('自定义规则');
  });

  it('formats a waiting log as a single countdown line', () => {
    const message = formatExecutionLogMessage(
      {
        id: 'wait-1',
        timestamp: new Date(0).toISOString(),
        level: 'warning',
        message: 'Meta API 内部节流等待',
        waitUntil: new Date(10_000).toISOString()
      },
      4_100
    );

    expect(message).toBe('Meta API 内部节流等待，剩余 6 秒');
  });

  it('formats proxy query logs with latency details and without the proxy password', () => {
    const message = formatProxyQueryLogMessage(
      {
        enabled: true,
        type: 'http',
        host: 'proxy.example.com',
        port: 8080,
        username: 'proxy-user',
        password: 'proxy-secret'
      },
      {
        ok: true,
        grade: 'normal',
        averageMs: 123,
        minMs: 100,
        maxMs: 150,
        attempts: 3,
        errorMessage: ''
      }
    );

    expect(message).toContain('代理检测完成：HTTP proxy.example.com:8080');
    expect(message).toContain('平均 123ms');
    expect(message).toContain('最小 100ms');
    expect(message).toContain('最大 150ms');
    expect(message).toContain('3 次');
    expect(message).not.toContain('proxy-secret');
  });

  it('formats Meta ad account query logs with returned account content', () => {
    const message = formatAdAccountQueryLogMessage([
      {
        id: 'act_1',
        name: 'Defend The Cubes-F3',
        account_status: 1,
        campaignCount: 4,
        adsetCount: 3,
        adCount: 2
      },
      {
        id: 'act_2',
        name: 'Inactive Account',
        account_status: 2,
        campaignCount: 0,
        adsetCount: 0,
        adCount: 0
      }
    ]);

    expect(message).toContain('Meta API 广告账户查询完成：返回 2 个');
    expect(message).toContain('Defend The Cubes-F3 / act_1');
    expect(message).toContain('Inactive Account / act_2');
    expect(message).not.toContain('广告系列 4');
  });

  it('shows a compact unloaded state instead of repeated pending counts', () => {
    const html = renderToStaticMarkup(
      <AccountSummaryPanel accounts={[{ id: 'act_1', name: '账户一' }]} selectedIds={['act_1']} />
    );
    expect(html).toContain('待加载');
    expect(html).toContain('资产概览待加载');
    expect(html).not.toContain('account-summary-action');
    expect(html.match(/class="pending">—<\/strong>/g)).toHaveLength(3);
    expect(html).not.toContain('<strong>待加载</strong>');
    expect(html).not.toContain('<strong>0</strong>');
  });

  it('shows loaded status without a redundant reload action after an asset summary loads', () => {
    const html = renderToStaticMarkup(
      <AccountSummaryPanel
        accounts={[{ id: 'act_1', name: '账户一', campaignCount: 1, adsetCount: 2, adCount: 3 }]}
        selectedIds={['act_1']}
      />
    );
    expect(html).toContain('已加载');
    expect(html).not.toContain('重新加载');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('资产概览待加载');
  });

  it('formats Meta source object query logs with per-account content', () => {
    const message = formatSourceObjectQueryLogMessage('campaign', {
      act_1: [
        { id: 'campaign_1', name: '新互动广告系列' },
        { id: 'campaign_2', name: '复购广告系列' }
      ],
      act_2: []
    });

    expect(message).toContain('Meta API 源对象查询完成：广告系列 2 个');
    expect(message).toContain('act_1：新互动广告系列 / campaign_1；复购广告系列 / campaign_2');
    expect(message).toContain('act_2：未查询到源对象');
  });
});

function countOccurrences(text: string, pattern: string): number {
  return text.split(pattern).length - 1;
}

function extractHtmlSection(html: string, className: string): string {
  const start = html.indexOf(className);
  const end = html.indexOf('</section>', start);
  return start >= 0 && end >= start ? html.slice(start, end) : '';
}

function expectLabelsInOrder(html: string, labels: string[]) {
  let cursor = -1;

  for (const label of labels) {
    const nextIndex = html.indexOf(label, cursor + 1);
    expect(nextIndex).toBeGreaterThan(cursor);
    cursor = nextIndex;
  }
}

function defaultAppConfigForTest() {
  return defaultAutomationConfig();
}
