import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveSourceIdForAccount, resolveTargetAccountIds } from '../../../shared/sourceMapping.js';
import type { AutomationConfig } from '../../../shared/types.js';
import { TextInput } from '../../components/FormControls.js';

export function CopySourcePages({ config }: { config: AutomationConfig }) {
  const ids = resolveTargetAccountIds(config);

  return <>{(ids.length ? ids : ['']).map((accountId) => <CopySourcePage key={accountId} config={config} accountId={accountId} />)}</>;
}

function CopySourcePage({ config, accountId }: { config: AutomationConfig; accountId: string }) {
  const { i18n } = useTranslation();
  const sourceId = resolveSourceIdForAccount(config, accountId, resolveTargetAccountIds(config));
  const manualOnly = false;
  const latestConfig = useRef(config);
  latestConfig.current = config;
  const [pageInfo, setPageInfo] = useState<{ key: string; text: string }>({ key: '', text: '' });
  const pageKey = `${accountId}:${config.sourceType}:${sourceId}`;
  const english = !i18n.language.startsWith('zh');
  useEffect(() => {
    if (manualOnly || !sourceId) return;
    let cancelled = false;
    setPageInfo({ key: pageKey, text: english ? 'Loading…' : '正在读取…' });
    const timer = setTimeout(() => {
      window.fbAdsAutomation.getCopySourcePages({ ...latestConfig.current, accountId: accountId }, sourceId)
        .then((result) => {
          if (cancelled) return;
          const text = result.pages.map((page) => page.name ? `${page.name} / ${page.id}` : page.id).join('；');
          const warning = result.unresolvedAds ? (english ? ` (${result.unresolvedAds} ads have unknown Pages)` : `（${result.unresolvedAds} 条广告主页未识别）`) : '';
          setPageInfo({ key: pageKey, text: (text || (english ? 'No Page identified' : '未识别到主页')) + warning });
        }).catch((error: unknown) => {
          if (!cancelled) setPageInfo({ key: pageKey, text: `${english ? 'Unable to read' : '读取失败'}：${error instanceof Error ? error.message : String(error)}` });
        });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [pageKey, sourceId, manualOnly, accountId, english]);
  return <div className="copy-object-name-row">
      {!manualOnly && <TextInput
        label={english ? 'Facebook Page' : 'Facebook 公共主页'}
        value={!sourceId ? (english ? 'Select a source first' : '请先选择源广告') : pageInfo.key === pageKey ? pageInfo.text : (english ? 'Loading…' : '正在读取…')}
        readOnly
        onChange={() => undefined}
      />}

  </div>;
}
