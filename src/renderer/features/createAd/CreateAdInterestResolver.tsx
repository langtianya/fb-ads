import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AutomationConfig } from '../../../shared/types.js';
import type { AdsManagerDetailedTargetingTarget } from '../../../shared/adsManagerSuggestedAudience.js';
import { SelectInput } from '../../components/FormControls.js';

export function CreateAdInterestResolver({ config, onChange }: {
  config: AutomationConfig;
  onChange(values: AdsManagerDetailedTargetingTarget[]): void;
}) {
  const { i18n } = useTranslation();
  const en = i18n.resolvedLanguage === 'en-US';
  const values = config.createAdSuggestedAudienceDetailedTargeting;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<Record<number, AdsManagerDetailedTargetingTarget[]>>({});
  const generation = useRef(0);
  useEffect(() => {
    generation.current++;
    setResults({});
    setError('');
    setBusy(false);
    return () => { generation.current++; };
  }, [values, config.createAdApi.targetAccountId, config.authorizationMode, config.accessToken]);

  async function search(index: number) {
    const version = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const candidates = await window.fbAdsAutomation.searchCreateAdInterests(config, values[index]!.name);
      if (version !== generation.current) return;
      setResults((current) => ({ ...current, [index]: candidates }));
      if (!candidates.length) setError(en ? 'No matching interest. Edit the name and search again.' : '未找到兴趣，请修改名称后重新查询。');
    } catch (cause) {
      if (version === generation.current) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (version === generation.current) setBusy(false);
    }
  }

  return <>
    {values.map((value, index) => /^\d+$/.test(value.id.trim()) ? null : (
      <div key={`${value.category}:${value.name}:${index}`}>
        {value.category === 'interest' ? <>
          <button type="button" className="create-ad-material-action" disabled={busy}
            onClick={() => void search(index)}>
            {busy ? (en ? 'Searching…' : '查询中…') : `${en ? 'Find interest' : '查询兴趣'}：${value.name}`}
          </button>
          {results[index]?.length ? <SelectInput
            label={en ? 'Choose matching interest' : '选择匹配的兴趣'} value="" disabled={busy}
            options={[{ label: en ? 'Select a result' : '请选择查询结果', value: '' },
              ...results[index]!.map((item) => ({ label: `${item.name} / ${item.id}`, value: item.id }))]}
            onChange={(id) => {
              const selected = results[index]?.find((item) => item.id === id);
              if (selected) onChange(values.map((item, position) => position === index ? selected : item));
            }}
          /> : null}
        </> : <p role="status">{en ? 'Only interests can be searched. Reinspect or remove' : '暂仅支持兴趣查询，请重新识别或移除'}：{value.name}</p>}
      </div>
    ))}
    {error ? <p role="alert">{error}</p> : null}
  </>;
}
