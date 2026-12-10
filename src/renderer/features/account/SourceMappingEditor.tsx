import { useState } from 'react';
import { resolveSourceIdForAccount, resolveSourceNameForAccount } from '../../../shared/sourceMapping.js';
import type { AdAccountOption, AutomationConfig, SourceObjectOption } from '../../../shared/types.js';
import { SelectInput } from '../../components/FormControls.js';
import { useTranslation } from 'react-i18next';

export function SourceMappingEditor({
  accounts,
  selectedIds,
  sourceObjectsByAccount,
  config,
  onChange,
  onQuery,
  queryEnabled = true,
  busy
}: {
  accounts: AdAccountOption[];
  selectedIds: string[];
  sourceObjectsByAccount: Record<string, SourceObjectOption[]>;
  config: AutomationConfig;
  onChange(accountId: string, patch: { sourceName?: string; sourceId?: string }): void;
  onQuery(): void;
  queryEnabled?: boolean;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const selectedAccounts = selectedIds.map((accountId) => {
    return accounts.find((account) => account.id === accountId) ?? { id: accountId, name: accountId };
  });

  if (selectedAccounts.length === 0) {
    return (
      <div className="source-map">
        <div className="source-map-toolbar">
          <span>{t('accounts.source')}</span>
          {queryEnabled ? <button type="button" onClick={onQuery} disabled>{t('accounts.querySource')}</button> : null}
        </div>
        <div className="source-map-empty">{t('accounts.chooseAccount')}</div>
      </div>
    );
  }

  return (
    <div className="source-map">
      <div className="source-map-toolbar">
        <span>{t('accounts.source')}</span>
        {queryEnabled ? (
          <button type="button" onClick={onQuery} disabled={busy}>{t('accounts.querySource')}</button>
        ) : null}
      </div>
      {selectedAccounts.map((account) => (
        <SourceMappingRow
          key={account.id}
          account={account}
          selectedIds={selectedIds}
          objects={sourceObjectsByAccount[account.id] ?? []}
          config={config}
          manualOnly={!queryEnabled}
          onChange={onChange}
        />
      ))}
    </div>
  );
}

function SourceMappingRow({
  account,
  selectedIds,
  objects,
  config,
  manualOnly,
  onChange
}: {
  account: AdAccountOption;
  selectedIds: string[];
  objects: SourceObjectOption[];
  config: AutomationConfig;
  manualOnly: boolean;
  onChange(accountId: string, patch: { sourceName?: string; sourceId?: string }): void;
}) {
  const { t } = useTranslation();
  const [manualSourceObjectId, setManualSourceObjectId] = useState('');
  const [manualSourceObjectError, setManualSourceObjectError] = useState('');
  const sourceId = resolveSourceIdForAccount(config, account.id, selectedIds);
  const sourceName = resolveSourceNameForAccount(config, account.id, selectedIds);
  const selectOptions = buildSourceSelectOptions(objects, sourceName, sourceId, {
    choose: t('accounts.chooseObject'), queryFirst: t('accounts.queryObjectsFirst'),
    saved: t('accounts.savedObject'), unnamed: t('accounts.unnamedObject')
  });

  function selectSourceObject(nextSourceId: string) {
    if (!nextSourceId) {
      onChange(account.id, { sourceName: '', sourceId: '' });
      return;
    }

    const selectedObject = objects.find((object) => object.id === nextSourceId);
    onChange(account.id, {
      sourceName: selectedObject?.name ?? sourceName,
      sourceId: nextSourceId
    });
  }

  function addManualSourceObject() {
    const nextSourceId = normalizeManualSourceObjectId(manualSourceObjectId);
    if (!nextSourceId) {
      setManualSourceObjectError(t('accounts.numericOnly'));
      return;
    }

    onChange(account.id, {
      sourceName: t('accounts.manualObjectName'),
      sourceId: nextSourceId
    });
    setManualSourceObjectId('');
    setManualSourceObjectError('');
  }

  return (
    <div className="source-map-row">
      <div className="source-map-account">
        <span>{account.name || account.id}</span>
        <small>{account.id}</small>
      </div>
      {manualOnly ? (
        <div className="manual-add-row">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            aria-label={t('accounts.manualObject')}
            placeholder={t('accounts.manualObject')}
            value={manualSourceObjectId}
            onChange={(event) => {
              setManualSourceObjectId(event.target.value);
              setManualSourceObjectError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addManualSourceObject();
              }
            }}
          />
          <button type="button" onClick={addManualSourceObject} disabled={!manualSourceObjectId.trim()}>
            {t('common.add')}
          </button>
          {manualSourceObjectError ? <span className="manual-add-error">{manualSourceObjectError}</span> : null}
        </div>
      ) : null}
      {!manualOnly ? (
        <>
          <SelectInput
            label={t('accounts.source')}
            value={sourceId}
            options={selectOptions}
            onChange={selectSourceObject}
            disabled={objects.length === 0 && !sourceId}
          />
          <span className="source-map-count">
            {objects.length > 0 ? t('accounts.queriedObjects', { count: objects.length }) : t('accounts.noObjects')}
          </span>
        </>
      ) : sourceId ? (
        <span className="source-map-count">{t('accounts.manualCurrent', { id: sourceId })}</span>
      ) : null}
    </div>
  );
}

export function normalizeManualSourceObjectId(value: string): string {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return '';
  }

  return trimmed;
}

function buildSourceSelectOptions(
  objects: SourceObjectOption[],
  selectedName: string,
  selectedId: string,
  labels: { choose: string; queryFirst: string; saved: string; unnamed: string }
): Array<{ label: string; value: string }> {
  const options = [
    { label: objects.length > 0 ? labels.choose : labels.queryFirst, value: '' }
  ];

  if (selectedId && !objects.some((object) => object.id === selectedId)) {
    options.push({
      label: formatSavedSourceObjectLabel(selectedName, selectedId, labels.saved),
      value: selectedId
    });
  }

  return [
    ...options,
    ...objects.map((object) => ({
      label: formatSourceObjectLabel(object, labels.unnamed),
      value: object.id
    }))
  ];
}

function formatSavedSourceObjectLabel(sourceName: string, sourceId: string, savedLabel: string): string {
  return `${sourceName || savedLabel} / ${sourceId}`;
}

function formatSourceObjectLabel(object: SourceObjectOption, unnamedLabel: string): string {
  const status = object.status || object.effective_status || object.configured_status || '';
  return `${object.name || unnamedLabel} / ${object.id}${status ? ` / ${status}` : ''}`;
}
