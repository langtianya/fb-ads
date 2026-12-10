import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AdAccountOption, CustomMetaApiRequest, ExternalGraphApiStatus, MetaApiDebugEntry } from '../../../shared/types.js';
import { WorkspacePanelFrame } from '../../components/WorkspacePanelFrame.js';

export function MetaApiDebugPanel({
  accounts,
  selectedIds,
  entries,
  externalStatus,
  onClear,
  onSend
}: {
  accounts: AdAccountOption[];
  selectedIds: string[];
  entries: MetaApiDebugEntry[];
  externalStatus: ExternalGraphApiStatus;
  onClear(): void;
  onSend(request: CustomMetaApiRequest): Promise<void>;
}) {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState('');
  const [userSelected, setUserSelected] = useState(false);
  const [copied, setCopied] = useState(false);
  const [method, setMethod] = useState<CustomMetaApiRequest['method']>('GET');
  const [url, setUrl] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  useEffect(() => {
    if (!userSelected) setSelectedId(entries.at(-1)?.id ?? '');
  }, [entries, userSelected]);
  const selected = useMemo(
    () => entries.find((entry) => entry.id === selectedId) ?? entries.at(-1),
    [entries, selectedId]
  );

  async function copySelected() {
    if (!selected) return;
    await navigator.clipboard.writeText(JSON.stringify(selected, null, 2));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function clear() {
    setSelectedId('');
    setUserSelected(false);
    setCopied(false);
    onClear();
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!url.trim()) { setSendError(t('apiDebug.urlRequired')); return; }
    setSending(true);
    setSendError('');
    setUserSelected(false);
    try {
      await onSend({ method, url: url.trim() });
    } catch (error) {
      setSendError(error instanceof Error ? error.message : String(error));
    } finally {
      setSending(false);
    }
  }

  return (
    <WorkspacePanelFrame accounts={accounts} selectedIds={selectedIds} showAccountOverview={false} bodyClassName="api-debug-panel">
      {externalStatus.kind === 'connected' ? (
        <div className="external-graph-api-status connected">
          <span className="external-graph-api-status-dot" aria-hidden="true" />
          <strong>{t('apiDebug.externalStatus.connected')}</strong>
          {externalStatus.port ? <code>127.0.0.1:{externalStatus.port}</code> : null}
        </div>
      ) : null}
      <form className="api-debug-request-form" onSubmit={(event) => void send(event)}>
        <label className="field">
          <span>{t('apiDebug.method')}</span>
          <select aria-label={t('apiDebug.method')} value={method} onChange={(event) => setMethod(event.target.value as CustomMetaApiRequest['method'])} disabled={sending}>
            <option value="GET">GET</option>
            <option value="POST">POST</option>
          </select>
        </label>
        <label className="field">
          <span>{t('apiDebug.url')}</span>
          <input aria-label={t('apiDebug.url')} value={url} onChange={(event) => setUrl(event.target.value)} placeholder={t('apiDebug.urlPlaceholder')} disabled={sending} />
        </label>
        <button className="primary-action-button" type="submit" disabled={sending}>{sending ? t('apiDebug.sending') : t('apiDebug.send')}</button>
      </form>
      {sendError ? <div className="api-debug-request-error" role="alert">{sendError}</div> : null}
      <div className="api-debug-toolbar">
        <span>{t('apiDebug.count', { count: entries.length })}</span>
        <div className="api-debug-toolbar-actions">
          <button className="secondary-action-button" type="button" disabled={!selected} onClick={() => void copySelected()}>{copied ? t('apiDebug.copied') : t('apiDebug.copy')}</button>
          <button className="danger-action-button" type="button" disabled={entries.length === 0} onClick={clear}>{t('apiDebug.clear')}</button>
        </div>
      </div>
      {entries.length === 0 ? <div className="empty-state">{t('apiDebug.empty')}</div> : (
        <div className="api-debug-layout">
          <div className="api-debug-list">
            {entries.map((entry) => (
              <button key={entry.id} className={selected?.id === entry.id ? 'active' : ''} onClick={() => { setSelectedId(entry.id); setUserSelected(true); }}>
                <span>{new Date(entry.startedAt).toLocaleTimeString()}</span>
                <strong>{entry.method}</strong>
                <code>{entry.path}</code>
                <em className={entry.networkError || (entry.status !== null && entry.status >= 400) ? 'failed' : 'success'}>
                  {entry.networkError ? 'ERR' : entry.status}
                </em>
                <small>{entry.durationMs} ms · {t('apiDebug.attempt', { count: entry.attempt })}</small>
                {entry.source === 'external' ? (
                  <span className="api-debug-source">{t('apiDebug.externalSource')}</span>
                ) : null}
                <span className={`api-debug-token-context ${entry.tokenContext}`}>
                  {t(`apiDebug.tokenContext.${entry.tokenContext}`)}
                </span>
              </button>
            ))}
          </div>
          {selected ? <div className="api-debug-detail">
            <h3>
              <span>{selected.method} {selected.url}</span>
              <small className={`api-debug-token-context ${selected.tokenContext}`}>
                {t(`apiDebug.tokenContext.${selected.tokenContext}`)}
              </small>
            </h3>
            <DebugBlock title={t('apiDebug.request')} value={{ headers: selected.requestHeaders, payload: selected.requestPayload }} />
            <DebugBlock title={t('apiDebug.responseHeaders')} value={selected.responseHeaders} />
            <DebugBlock title={t('apiDebug.response')} value={selected.responseBody} />
            {selected.networkError ? <DebugBlock title={t('apiDebug.networkError')} value={selected.networkError} /> : null}
          </div> : null}
        </div>
      )}
    </WorkspacePanelFrame>
  );
}

function DebugBlock({ title, value }: { title: string; value: unknown }) {
  return <section><h4>{title}</h4><pre>{JSON.stringify(value, null, 2)}</pre></section>;
}
