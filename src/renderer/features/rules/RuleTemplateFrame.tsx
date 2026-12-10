import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AutomationConfig, SavedRuleTemplate } from '../../../shared/types.js';
import { SelectInput, TextArea, TextInput } from '../../components/FormControls.js';
import {
  addRuleConditionJson,
  buildRuleActionJson,
  buildRuleEditorModeOptions,
  createDefaultRuleConditionDraft,
  formatRuleConditionChip,
  isRuleConditionValueValid,
  removeRuleConditionJson,
  updateRuleConditionJson,
  type RuleConditionDraft,
  type RuleEditorMode,
  type RulePublicationMode,
  type RuleTemplateFrameState
} from '../../ruleTemplateUi.js';

export function RuleTemplateFrame({
  config,
  frame,
  savedRuleTemplates,
  selectedSavedRuleId,
  advancedOpen,
  onSavedRuleChange,
  onToggleAdvanced,
  onRulePublicationModeChange,
  onRuleTemplateChange,
  onCreate
}: {
  config: AutomationConfig;
  frame: RuleTemplateFrameState;
  savedRuleTemplates: SavedRuleTemplate[];
  selectedSavedRuleId: string;
  advancedOpen: boolean;
  onSavedRuleChange(value: string): void;
  onToggleAdvanced(): void;
  onRulePublicationModeChange(value: RulePublicationMode): void;
  onRuleTemplateChange(patch: Partial<AutomationConfig['ruleTemplate']>): void;
  onCreate(): void;
}) {
  const { t } = useTranslation();
  const [conditionDraft, setConditionDraft] = useState<RuleConditionDraft>(() => ({
    ...createDefaultRuleConditionDraft(),
    timeRange: frame.condition.timeRange
  }));
  const [editingConditionIndex, setEditingConditionIndex] = useState<number | null>(null);
  const canAddCondition = conditionDraft.metric !== ''
    && conditionDraft.operator !== ''
    && isRuleConditionValueValid(conditionDraft.value);
  const modeOptions = buildRuleEditorModeOptions(advancedOpen).map((option) => ({
    ...option,
    label: t(option.value === 'basic' ? 'rules.basic' : 'rules.advanced')
  }));
  const localizedFrame = localizeRuleFrame(frame, config.ruleTemplate.applyLevel, t);

  useEffect(() => {
    setConditionDraft({
      ...createDefaultRuleConditionDraft(),
      timeRange: frame.condition.timeRange
    });
    setEditingConditionIndex(null);
  }, [selectedSavedRuleId]);

  function patchCondition(patch: Partial<RuleConditionDraft>) {
    setConditionDraft((current) => ({ ...current, ...patch }));
  }

  function changeRuleAction(selectedAction: string) {
    onRuleTemplateChange({
      actionJson: buildRuleActionJson(selectedAction)
    });
  }

  function changeApplyObject(applyLevel: string) {
    onRuleTemplateChange({
      applyLevel: applyLevel as AutomationConfig['ruleTemplate']['applyLevel']
    });
  }

  function changeEditorMode(mode: RuleEditorMode) {
    const nextAdvancedOpen = mode === 'advanced';
    if (nextAdvancedOpen !== advancedOpen) {
      onToggleAdvanced();
    }
  }

  function addCondition() {
    if (!canAddCondition) {
      return;
    }

    onRuleTemplateChange({
      conditionsJson: addRuleConditionJson(frame.advanced.conditionsJson, conditionDraft)
    });
    setConditionDraft({
      ...createDefaultRuleConditionDraft(),
      timeRange: conditionDraft.timeRange
    });
    setEditingConditionIndex(null);
  }

  function editCondition(index: number, condition: RuleConditionDraft) {
    setConditionDraft(condition);
    setEditingConditionIndex(index);
  }

  function applyCondition() {
    if (!canAddCondition || editingConditionIndex === null) {
      return;
    }

    onRuleTemplateChange({
      conditionsJson: updateRuleConditionJson(frame.advanced.conditionsJson, editingConditionIndex, conditionDraft)
    });
    setConditionDraft({
      ...createDefaultRuleConditionDraft(),
      timeRange: conditionDraft.timeRange
    });
    setEditingConditionIndex(null);
  }

  function removeCondition(index: number) {
    onRuleTemplateChange({
      conditionsJson: removeRuleConditionJson(frame.advanced.conditionsJson, index)
    });
    setEditingConditionIndex(null);
  }

  return (
    <div className="rule-frame">
      <div className="rule-frame-head">
        <strong className="rule-frame-title">{t('rules.title')}</strong>
        <p className="rule-frame-description">{t('rules.description')}</p>
      </div>

      <SelectInput
        label={t('rules.saved')}
        value={selectedSavedRuleId}
        options={[
          { label: t('rules.new'), value: '' },
          ...savedRuleTemplates.map((rule) => ({ label: rule.name, value: rule.id }))
        ]}
        onChange={onSavedRuleChange}
      />

      <div className="rule-publication-block">
        <span className="rule-block-title">{t('rules.publicationTitle')}</span>
        <div className="rule-publication-list">
          {localizedFrame.publicationOptions.map((option) => (
            <label
              key={option.value}
              className={option.checked ? 'rule-publication-option selected' : 'rule-publication-option'}
            >
              <input
                type="radio"
                name="rule-publication"
                checked={option.checked}
                onChange={() => onRulePublicationModeChange(option.value)}
              />
              <span>
                <strong>{option.label}</strong>
                <small>{option.description}</small>
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="rule-editor-mode-grid">
        {modeOptions.map((option) => (
          <button
            key={option.value}
            type="button"
            className={option.checked ? 'rule-editor-mode-card selected' : 'rule-editor-mode-card'}
            aria-pressed={option.checked}
            onClick={() => changeEditorMode(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {advancedOpen ? (
        <div className="rule-advanced-panel">
          <TextArea
            label={t('rules.conditionsJson')}
            value={frame.advanced.conditionsJson}
            onChange={(conditionsJson) => onRuleTemplateChange({ conditionsJson })}
          />
          <TextArea
            label={t('rules.actionJson')}
            value={frame.advanced.actionJson}
            onChange={(actionJson) => onRuleTemplateChange({ actionJson })}
          />
        </div>
      ) : (
        <>
          <TextInput label={t('rules.name')} value={frame.name} onChange={(name) => onRuleTemplateChange({ name })} />

          <div className="rule-frame-grid">
            <SelectInput
              label={t('rules.appliesTo')}
              value={config.ruleTemplate.applyLevel}
              options={localizedFrame.applyObjectOptions}
              onChange={changeApplyObject}
            />
            <SelectInput
              label={t('rules.action')}
              value={frame.action}
              options={localizedFrame.actionOptions}
              onChange={changeRuleAction}
            />
          </div>

          <div className="rule-info-strip">
            <span aria-hidden="true">i</span>
            <p>{t('rules.applyHint')}</p>
          </div>

          <div className="rule-block">
            <div className="rule-block-title">{t('rules.conditions')}</div>
            {frame.conditions.length > 0 ? (
              <div className="rule-condition-chips">
                {frame.conditions.map((condition, index) => (
                  <span key={`${condition.metric}-${condition.operator}-${condition.value}-${index}`} className="rule-condition-chip">
                    <button
                      type="button"
                      className="rule-condition-chip-edit"
                      onClick={() => editCondition(index, condition)}
                    >
                      {formatRuleConditionChip(condition)}
                    </button>
                    <button type="button" aria-label={t('rules.removeCondition', { index: index + 1 })} onClick={() => removeCondition(index)}>
                      x
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <div className="rule-condition-row">
              <SelectInput
                label={t('rules.metric')}
                value={conditionDraft.metric}
                options={localizedFrame.conditionMetricOptions}
                onChange={(metric) => patchCondition({ metric })}
              />
              <SelectInput
                label={t('rules.comparison')}
                value={conditionDraft.operator}
                options={localizedFrame.conditionOperatorOptions}
                onChange={(operator) => patchCondition({ operator })}
              />
              <label className="field rule-money-field">
                <span>{t('rules.value')}</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={conditionDraft.value}
                  onChange={(event) => patchCondition({ value: event.target.value })}
                />
              </label>
              <button
                type="button"
                className="rule-add-button"
                onClick={editingConditionIndex === null ? addCondition : applyCondition}
                disabled={!canAddCondition}
              >
                {editingConditionIndex === null ? t('rules.add') : t('rules.apply')}
              </button>
              <button
                type="button"
                className="rule-remove-button"
                aria-label={t('rules.clear')}
                onClick={() => setConditionDraft({
                  ...createDefaultRuleConditionDraft(),
                  timeRange: conditionDraft.timeRange
                })}
              >
                x
              </button>
            </div>
          </div>

          <SelectInput
            label={t('rules.timeRange')}
            value={conditionDraft.timeRange}
            options={frame.timeRangeOptions}
            onChange={(timeRange) => patchCondition({ timeRange })}
          />

          <div className="rule-block">
            <div className="rule-block-title">{t('rules.schedule')}</div>
            <div className="rule-schedule-list">
              {localizedFrame.scheduleOptions.map((option) => (
                <label key={option.id} className="rule-schedule-option">
                  <input
                    type="radio"
                    name="rule-schedule"
                    checked={option.checked}
                    onChange={() => onRuleTemplateChange({ schedule: option.value })}
                  />
                  <span>
                    <strong>{option.label}</strong>
                    <small>{option.description}</small>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="rule-notification-block">
        <div className="rule-block-title">{t('rules.notification')} <span aria-hidden="true">i</span></div>
        <label className="rule-notification-option">
          <input type="checkbox" checked readOnly />
          <span>
            <strong>{t('rules.facebookNotification')}</strong>
            <small>{t('rules.notificationHint')}</small>
          </span>
        </label>
        <div className="rule-notification-recipient">
          <strong>{t('rules.recipients')} <span aria-hidden="true">i</span></strong>
          <span>{frame.notification.recipientName}</span>
        </div>
      </div>

      <div className="rule-frame-footer">
        <button type="button" className="rule-create-button" onClick={onCreate} disabled={!frame.name.trim()}>
          {t('rules.saveRule')}
        </button>
      </div>
    </div>
  );
}

function localizeRuleFrame(frame: RuleTemplateFrameState, applyLevel: string, t: (key: string) => string): RuleTemplateFrameState {
  const levelSuffix = applyLevel === 'campaign' ? 'Campaign' : applyLevel === 'ad' ? 'Ad' : 'Adset';
  const optionKeys: Record<string, string> = {
    campaign: 'rules.allCampaigns', adset: 'rules.allAdsets', ad: 'rules.allAds',
    pause_adset: `rules.pause${levelSuffix}`, activate_adset: `rules.activate${levelSuffix}`, send_notification: 'rules.notifyOnly',
    spent: 'rules.spent', total_spent: 'rules.totalSpent', impressions: 'rules.impressions',
    cpm: 'rules.cpm', cost_per_link_click: 'rules.linkClickCost', ctr: 'rules.ctr',
    greater_than: 'rules.greaterThan', less_than: 'rules.lessThan'
  };
  const translateOptions = (options: RuleTemplateFrameState['applyObjectOptions']) => options.map((option) => ({
    ...option, label: optionKeys[option.value] ? t(optionKeys[option.value]!) : option.label
  }));
  return {
    ...frame,
    publicationOptions: frame.publicationOptions.map((option) => ({
      ...option,
      label: t(option.value === 'local_only' ? 'rules.localOnly' : option.value === 'facebook_disabled' ? 'rules.disabled' : 'rules.enabled'),
      description: t(option.value === 'local_only' ? 'rules.localOnlyDescription' : option.value === 'facebook_disabled' ? 'rules.disabledDescription' : 'rules.enabledDescription')
    })),
    applyObjectOptions: translateOptions(frame.applyObjectOptions),
    actionOptions: translateOptions(frame.actionOptions),
    conditionMetricOptions: translateOptions(frame.conditionMetricOptions),
    conditionOperatorOptions: translateOptions(frame.conditionOperatorOptions),
    scheduleOptions: frame.scheduleOptions.map((option) => ({ ...option,
      label: t(option.id === 'daily' ? 'rules.daily' : 'rules.longTerm'),
      description: t(option.id === 'daily' ? 'rules.dailyDescription' : 'rules.longTermDescription')
    }))
  };
}
