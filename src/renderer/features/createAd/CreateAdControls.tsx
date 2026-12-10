import { DIRECT_PLACEMENTS, isFacebookPageVisit } from '../../../shared/directCreateAd.js';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ADS_MANAGER_CALL_TO_ACTION_DEFINITIONS } from '../../../shared/adsManagerCallToActions.js';
import {
  ADS_MANAGER_SUGGESTED_AUDIENCE_GENDERS,
  ADS_MANAGER_SUGGESTED_AUDIENCE_MAX_AGES,
  ADS_MANAGER_SUGGESTED_AUDIENCE_MIN_AGES,
  formatCreateAdSuggestedAudienceDetailedTargeting,
  parseCreateAdSuggestedAudienceDetailedTargetingText,
  type AdsManagerDetailedTargetingTarget
} from '../../../shared/adsManagerSuggestedAudience.js';
import { splitRegionTokens } from '../../../shared/createAdSourceRecognition.js';
import { mapAdsManagerRegionCodesToChineseNames } from '../../../shared/adsManagerRegions.js';
import type {
  AutomationConfig,
  CreateAdApiAssets,
  CreateAdConversionLocation,
  CreateAdObjective,
  CreateAdPerformanceGoal,
  CreateAdSalesConversionEvent
} from '../../../shared/types.js';
import { CheckRow, SelectInput, TextInput } from '../../components/FormControls.js';
import { CreateAdInterestResolver } from './CreateAdInterestResolver.js';

const conversionLocationOptions: Array<{ label: string; value: CreateAdConversionLocation }> = [
  { label: '网站', value: 'website' }
];

const engagementConversionLocationOptions: Array<{ label: string; value: CreateAdConversionLocation }> = [
  { label: '网站', value: 'website' },
  { label: 'Instagram 或 Facebook', value: 'instagram-or-facebook' }
];

const performanceGoalOptions: Array<{ label: string; value: CreateAdPerformanceGoal }> = [
  { label: 'Facebook 公共主页访问量最大化', value: 'page-visits' },
  { label: '公共主页获赞数最大化', value: 'page-likes' }
];

const emptyCreateAdApiAssets: CreateAdApiAssets = {
  account: { id: '', name: '' },
  pages: [],
  pixels: [],
  targetMaterials: []
};

const conversionEventOptions: Array<{ label: string; value: CreateAdSalesConversionEvent }> = [
  { label: '购物', value: 'purchase' }
];

const callToActionOptions: Array<{
  label: string;
  value: AutomationConfig['createAdCallToAction'];
}> = [
    { label: '', value: '' },
    ...ADS_MANAGER_CALL_TO_ACTION_DEFINITIONS
  ];

const suggestedAudienceMinAgeOptions: Array<{
  label: string;
  value: AutomationConfig['createAdSuggestedAudienceMinAge'];
}> = [
    { label: '未识别', value: '' },
    ...ADS_MANAGER_SUGGESTED_AUDIENCE_MIN_AGES.map((value) => ({ label: value, value }))
  ];

const suggestedAudienceMaxAgeOptions: Array<{
  label: string;
  value: AutomationConfig['createAdSuggestedAudienceMaxAge'];
}> = [
    { label: '未识别', value: '' },
    ...ADS_MANAGER_SUGGESTED_AUDIENCE_MAX_AGES.map((value) => ({ label: value, value }))
  ];

const suggestedAudienceGenderOptions: Array<{
  label: string;
  value: AutomationConfig['createAdSuggestedAudienceGender'];
}> = [
    { label: '未识别', value: '' },
    ...ADS_MANAGER_SUGGESTED_AUDIENCE_GENDERS.map((value) => ({
      label: value === 'all' ? '不限' : value === 'men' ? '男性' : value === 'women' ? '女性' : '无',
      value
    }))
  ];

export function CreateAdControls({
  config,
  onConfigChange,
  apiAssets = emptyCreateAdApiAssets,
  materialAssetsByAccount = {},
  apiAssetsLoading = false,
  importedPageName = '',
  pageControls,
  accountOptions = [],
  onUploadBusyChange
}: {
  config: AutomationConfig;
  onConfigChange(patch: Partial<AutomationConfig>): void;
  apiAssets?: CreateAdApiAssets;
  materialAssetsByAccount?: Record<string, CreateAdApiAssets>;
  apiAssetsLoading?: boolean;
  importedPageName?: string;
  pageControls?: import('react').ReactNode;
  accountOptions?: Array<{ id: string; name: string }>;
  onUploadBusyChange?(busy: boolean): void;
}) {
  const { t, i18n } = useTranslation();
  const salesSelected = config.createAdObjective === 'sales';
  const engagementSelected = config.createAdObjective === 'engagement';
  const websiteConversionSelected = config.createAdConversionLocation === 'website';
  const instagramOrFacebookConversionSelected =
    engagementSelected && config.createAdConversionLocation === 'instagram-or-facebook';
  const currentConversionLocationOptions = engagementSelected
    ? engagementConversionLocationOptions.map((option) => ({ ...option, label: option.value === 'website' ? t('createAd.website') : t('createAd.instagramFacebook') }))
    : conversionLocationOptions.map((option) => ({ ...option, label: t('createAd.website') }));
  const currentCallToActionOptions = instagramOrFacebookConversionSelected
    ? callToActionOptions.filter(option => option.value === (config.createAdPerformanceGoal === 'page-likes' ? 'LIKE_PAGE' : 'VISIT_PROFILE'))
    : callToActionOptions;
  const localizedConversionEventOptions = conversionEventOptions.map((option) => ({ ...option, label: t('createAd.purchase') }));
  const localizedGenderOptions = suggestedAudienceGenderOptions.map((option) => ({ ...option, label: !option.value ? t('createAd.unrecognized') : option.value === 'all' ? t('createAd.all') : option.value === 'men' ? t('createAd.men') : option.value === 'women' ? t('createAd.women') : t('createAd.none') }));

  const eligibleApiPages = apiAssets.pages.filter((page) => page.tasks.includes('ADVERTISE'));
  const apiPageOptions = buildApiAssetOptions(
    eligibleApiPages,
    config.createAdApi.targetPageId,
    apiAssets.pages.find((page) => page.id === config.createAdApi.targetPageId)?.name || importedPageName
  );
  const apiPixelOptions = buildApiAssetOptions(
    apiAssets.pixels,
    config.createAdApi.targetPixelId,
    config.createAdSalesPixelName
  );
  const regionField = (
    <CreateAdRegionInput
      key={JSON.stringify(config.createAdSalesRegion)}
      values={config.createAdSalesRegion}
      onCommit={(createAdSalesRegion) => onConfigChange({ createAdSalesRegion })}
    />
  );

  return (
    <div className="create-ad-controls">
      <div className="create-ad-primary-row">
        <SelectInput
          label={t('copy.initialStatus')}
          value={config.initialStatus === 'ACTIVE' ? 'ACTIVE' : 'PAUSED'}
          options={[
            { label: t('copy.paused'), value: 'PAUSED' },
            { label: t('copy.active'), value: 'ACTIVE' }
          ]}
          onChange={(initialStatus) => onConfigChange({
            initialStatus: initialStatus as AutomationConfig['initialStatus']
          })}
        />
        <CheckRow items={[{
          label: t('copy.enhancements'),
          checked: config.enableRequiredCreativeEnhancements || config.enableAdvancedCreativeEnhancements,
          disabled: apiAssetsLoading,
          onChange: (enabled) => onConfigChange({
            enableRequiredCreativeEnhancements: enabled,
            enableAdvancedCreativeEnhancements: enabled
          })
        }]} />
      </div>
      <div className="create-ad-objective-switch" role="tablist" aria-label={t('createAd.objective')}>
        <button
          type="button"
          role="tab"
          aria-selected={salesSelected}
          className={`create-ad-objective-tab ${salesSelected ? 'selected' : ''}`}
          onClick={() => selectObjective('sales', onConfigChange)}
        >
          {t('createAd.sales')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={engagementSelected}
          className={`create-ad-objective-tab ${engagementSelected ? 'selected' : ''}`}
          onClick={() => selectObjective('engagement', onConfigChange)}
        >
          {t('createAd.engagement')}
        </button>
      </div>

      <div className="create-ad-objective-panel">
        <SelectInput
          label={t('createAd.conversionLocation')}
          value={config.createAdConversionLocation}
          options={currentConversionLocationOptions}
          onChange={(createAdConversionLocation) => onConfigChange({
            createAdConversionLocation: createAdConversionLocation as CreateAdConversionLocation,
            ...(createAdConversionLocation === 'instagram-or-facebook'
              ? { createAdCallToAction: config.createAdPerformanceGoal === 'page-likes' ? 'LIKE_PAGE' as const : 'VISIT_PROFILE' as const }
              : config.createAdCallToAction === 'VISIT_PROFILE' ? { createAdCallToAction: 'LEARN_MORE' as const } : {})
          })}
        />
        {instagramOrFacebookConversionSelected && <SelectInput
          label={t('createAd.performanceGoal')}
          value={config.createAdPerformanceGoal}
          options={performanceGoalOptions.map(option => ({
            ...option,
            label: option.value === 'page-visits' ? t('createAd.pageVisits') : t('createAd.pageLikes')
          }))}
          onChange={(createAdPerformanceGoal) => onConfigChange({
            createAdPerformanceGoal: createAdPerformanceGoal as CreateAdPerformanceGoal,
            createAdCallToAction: createAdPerformanceGoal === 'page-likes' ? 'LIKE_PAGE' : 'VISIT_PROFILE'
          })}
        />}
        {websiteConversionSelected ? (
          <>
            <div className="create-ad-sales-fields">
              <SelectInput
                label={t('createAd.dataset')}
                value={config.createAdApi.targetPixelId}
                options={[{ label: t('createAd.dataset'), value: '' }, ...apiPixelOptions]}
                onChange={(targetPixelId) => {
                  const selectedPixel = apiAssets.pixels.find((pixel) => pixel.id === targetPixelId);
                  onConfigChange({
                    createAdApi: { ...config.createAdApi, targetPixelId },
                    createAdSalesPixelId: targetPixelId,
                    createAdSalesPixelName: selectedPixel?.name ?? ''
                  });
                }}
              />
              <SelectInput
                label={t('createAd.conversionEvent')}
                value={config.createAdSalesConversionEvent}
                options={localizedConversionEventOptions}
                onChange={(createAdSalesConversionEvent) =>
                  onConfigChange({ createAdSalesConversionEvent: createAdSalesConversionEvent as CreateAdSalesConversionEvent })
                }
              />
            </div>
            {regionField}
          </>
        ) : null}
        {instagramOrFacebookConversionSelected && !salesSelected ? regionField : null}
        {/* ===== 受众定向 ===== */}
        <div className="audience-fieldset">
          <span className="audience-fieldset-label">{t('createAd.suggestedAudience')}</span>

          <div className="audience-group">
            <span className="audience-group-label">{t('createAd.age')}</span>
            <div className="audience-age-row">
              <SelectInput
                label=""
                value={config.createAdSuggestedAudienceMinAge}
                options={suggestedAudienceMinAgeOptions}
                onChange={(value) => onConfigChange({
                  createAdSuggestedAudienceMinAge: value as AutomationConfig['createAdSuggestedAudienceMinAge']
                })}
              />
              <SelectInput
                label=""
                value={config.createAdSuggestedAudienceMaxAge}
                options={suggestedAudienceMaxAgeOptions}
                onChange={(value) => onConfigChange({
                  createAdSuggestedAudienceMaxAge: value as AutomationConfig['createAdSuggestedAudienceMaxAge']
                })}
              />
            </div>
          </div>

          <div className="audience-group">
            <span className="audience-group-label">{t('createAd.gender')}</span>
            <div className="audience-gender-options">
              {localizedGenderOptions.filter((opt) => opt.value !== '').map((option) => (
                <label key={option.value} className={`audience-gender-radio ${config.createAdSuggestedAudienceGender === option.value ? 'selected' : ''}`}>
                  <input
                    type="radio"
                    name="suggested-audience-gender"
                    value={option.value}
                    checked={config.createAdSuggestedAudienceGender === option.value}
                    onChange={() => onConfigChange({
                      createAdSuggestedAudienceGender: option.value as AutomationConfig['createAdSuggestedAudienceGender']
                    })}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </div>

          <CreateAdDetailedTargetingInput
            preserveIds={true}
            key={JSON.stringify(config.createAdSuggestedAudienceDetailedTargeting)}
            values={config.createAdSuggestedAudienceDetailedTargeting}
            onCommit={(createAdSuggestedAudienceDetailedTargeting) => onConfigChange({
              createAdSuggestedAudienceDetailedTargeting
            })}
          />
          <CreateAdInterestResolver config={config} onChange={(createAdSuggestedAudienceDetailedTargeting) =>
            onConfigChange({ createAdSuggestedAudienceDetailedTargeting })} />
        </div>
        <SelectInput label={t('createAd.placements')} value={config.createAdPlacementMode}
          options={[{ label: t('createAd.automaticPlacements'), value: 'automatic' }, { label: t('createAd.directManualPlacements'), value: 'manual' }]}
          onChange={(value) => onConfigChange({ createAdPlacementMode: value as AutomationConfig['createAdPlacementMode'] })} />
        {config.createAdPlacementMode === 'manual' ? <CheckRow items={DIRECT_PLACEMENTS.map(id => ({
          label: id, checked: config.createAdPlacementControls.some(item => item.id === id && item.checked),
          onChange: (checked: boolean) => onConfigChange({ createAdPlacementControls: [
            ...config.createAdPlacementControls.filter(item => item.id !== id),
            { id, label: id, group: id.split('/')[0]!, checked }
          ] })
        }))} /> : null}
        {pageControls ?? <SelectInput
          label={t('copy.targetPage')}
          value={config.createAdApi.targetPageId}
          options={[{ label: t('copy.targetPage'), value: '' }, ...apiPageOptions]}
          disabled={apiAssetsLoading}
          onChange={(targetPageId) => onConfigChange({ createAdApi: { ...config.createAdApi, targetPageId }, pageId: targetPageId })}
        />}
        {!isFacebookPageVisit(config) && (
          <>
            <TextInput
              label={t('createAd.websiteUrl')}
              value={config.createAdSalesWebsiteUrl}
              onChange={(createAdSalesWebsiteUrl) => onConfigChange({ createAdSalesWebsiteUrl })}
            />
          </>
        )}
        <DirectMaterials config={config} assets={apiAssets} materialAssetsByAccount={materialAssetsByAccount} accountOptions={accountOptions} loading={apiAssetsLoading} onConfigChange={onConfigChange} onUploadBusyChange={onUploadBusyChange ?? (() => {})} />
        <TextInput
          label={t('createAd.primaryText')}
          value={config.createAdPrimaryText}
          onChange={(createAdPrimaryText) => onConfigChange({ createAdPrimaryText })}
        />
        <TextInput
          label={t('createAd.headline')}
          value={config.createAdHeadline}
          onChange={(createAdHeadline) => onConfigChange({ createAdHeadline })}
        />
        <TextInput
          label={t('createAd.description')}
          value={config.createAdDescription}
          onChange={(createAdDescription) => onConfigChange({ createAdDescription })}
        />
        <SelectInput
          label={t('createAd.callToAction')}
          value={config.createAdCallToAction}
          options={currentCallToActionOptions.map(option => option.value === 'VISIT_PROFILE'
            ? { ...option, label: t('createAd.visitFacebookPage') }
            : option)}
          onChange={(value) => {
            const createAdCallToAction =
              value as AutomationConfig['createAdCallToAction'];
            onConfigChange({ createAdCallToAction });
          }}
        />
      </div>

      <div className="copy-object-name-row">
        <TextInput
          label={t('createAd.campaignName')}
          value={config.campaignName}
          onChange={(campaignName) => onConfigChange({ campaignName })}
        />
      </div>
      <div className="copy-object-name-row">
        <TextInput
          label={t('createAd.adsetName')}
          value={config.adsetName}
          onChange={(adsetName) => onConfigChange({ adsetName })}
        />
      </div>
      <div className="copy-object-name-row">
        <TextInput
          label={t('createAd.adName')}
          value={config.adName}
          onChange={(adName) => onConfigChange({ adName })}
        />
      </div>

    </div>
  );
}

function DirectMaterials({ config, assets, materialAssetsByAccount, accountOptions, loading, onConfigChange, onUploadBusyChange }: {
  config: AutomationConfig; assets: CreateAdApiAssets; loading: boolean;
  materialAssetsByAccount: Record<string, CreateAdApiAssets>;
  accountOptions: Array<{ id: string; name: string }>;
  onConfigChange(patch: Partial<AutomationConfig>): void;
  onUploadBusyChange?(busy: boolean): void;
}) {
  const { t } = useTranslation();
  const api = config.createAdApi;
  const accountIds = [...new Set((config.targetAccountIds.length ? config.targetAccountIds : [api.targetAccountId]).filter(Boolean))];
  const accounts = accountIds.length ? accountIds : [''];
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [uploadResults, setUploadResults] = useState<Array<{ accountId: string; name: string; messageKey: string }>>([]);
  const latestConfig = useRef(config);
  latestConfig.current = config;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const upload = async (accountId: string, index: number, slots: typeof api.materials) => {
    if (uploading !== null || !accountId) return;
    setUploading(accountId);
    onUploadBusyChange?.(true);
    setUploadError('');
    try {
      const scopedConfig: AutomationConfig = {
        ...config,
        accountId,
        targetAccountIds: [accountId],
        createAdApi: { ...api, targetAccountId: accountId, materials: slots }
      };
      const results = await window.fbAdsAutomation.uploadCreateAdMaterial(scopedConfig);
      if (!results || !mounted.current) return;
      const current = latestConfig.current;
      if (current.createAdApi !== api || current.accessToken !== config.accessToken
        || current.targetAccountIds.join() !== config.targetAccountIds.join()) return;
      const createAdAccounts = { ...current.createAdAccounts };
      for (const { accountId, asset } of results) {
        if (!asset) continue;
        const saved = createAdAccounts[accountId];
        const accountMaterials = [...slots];
        while (accountMaterials.length <= index) accountMaterials.push({ kind: 'image', id: '' });
        accountMaterials[index] = { id: asset.id, kind: asset.kind, name: asset.name };
        createAdAccounts[accountId] = {
          accountName: saved?.accountName ?? accountId,
          currency: saved?.currency ?? (accountId === api.targetAccountId ? current.currency : ''),
          timezone: saved?.timezone ?? (accountId === api.targetAccountId ? current.timezone : ''),
          targetPageId: current.excelImportId ? saved?.targetPageId ?? '' : api.targetPageId,
          targetPixelId: saved?.targetPixelId ?? (accountId === api.targetAccountId ? api.targetPixelId : ''),
          materials: accountMaterials
        };
        if (accountId === api.targetAccountId) {
          onConfigChange({ createAdAccounts, createAdApi: { ...api, materials: accountMaterials } });
          continue;
        }
      }
      if (!results.some(result => result.accountId === api.targetAccountId && result.asset)) {
        onConfigChange({ createAdAccounts });
      }
      setUploadError(results.filter(item => item.error).map(item => `${item.accountId}: ${item.error}`).join('；'));
      const uploadMessages = results.flatMap(({ accountId, asset }) => asset?.uploadOutcome ? [{
        accountId,
        name: asset.name,
        messageKey: asset.uploadOutcome === 'matched' ? 'createAd.imageMatched'
          : asset.kind === 'image' ? 'createAd.imageUploaded' : 'createAd.videoUploaded'
      }] : []);
      // Keep all results in the DOM for accessibility and animate each row in
      // sequence so a multi-account upload is readable instead of appearing as
      // one dense block.
      setUploadResults(previous => [...previous, ...uploadMessages]);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : t('createAd.uploadFailed'));
    } finally {
      setUploading(null);
      onUploadBusyChange?.(false);
    }
  };
  const accountMaterialSlots = (accountId: string) => {
    const selected = accountId === api.targetAccountId
      ? api.materials
      : config.createAdAccounts[accountId]?.materials ?? [];
    return selected.length ? selected : [{ kind: 'image' as const, id: '' }];
  };
  const accountName = (accountId: string) => config.createAdAccounts[accountId]?.accountName?.trim()
    || accountOptions.find(account => account.id.replace(/^act_/, '') === accountId.replace(/^act_/, ''))?.name?.trim()
    || accountId.replace(/^act_/, '');
  const updateAccountMaterials = (accountId: string, materials: typeof api.materials) => {
    if (accountId === api.targetAccountId) {
      onConfigChange({ createAdApi: { ...api, materials } });
      return;
    }
    const saved = config.createAdAccounts[accountId];
    onConfigChange({ createAdAccounts: { ...config.createAdAccounts, [accountId]: {
      accountName: saved?.accountName ?? accountId,
      currency: saved?.currency ?? '', timezone: saved?.timezone ?? '',
      targetPageId: config.excelImportId ? saved?.targetPageId ?? '' : api.targetPageId, targetPixelId: saved?.targetPixelId ?? '', materials
    } } });
  };
  return <div className="create-ad-source-material-list">
    <SelectInput label={t('createAd.directFormat')} value={api.format} disabled={loading}
      options={['single', 'carousel', 'flexible'].map(value => ({ value, label: t('createAd.directFormats.' + value) }))}
      onChange={format => onConfigChange({ createAdApi: {
        ...api, format: format as typeof api.format,
        materials: format === 'single' ? api.materials.slice(0, 1) : api.materials
      } })} />
    {accounts.map(accountId => {
      const slots = accountMaterialSlots(accountId);
      const accountAssets = materialAssetsByAccount[accountId] ?? (accountId === api.targetAccountId ? assets : emptyCreateAdApiAssets);
      return <div className="create-ad-material-account" key={accountId}>
        {slots.map((slot, index) => <div className="create-ad-material-mapping-row" key={index}>
          <div className="create-ad-material-selector-row">
          <SelectInput label={accounts.length > 1
            ? `${t('createAd.creative')} ${index + 1}-${t('createAd.accountMaterial')}: ${accountName(accountId)}`
            : t('createAd.creative') + ' ' + (index + 1)}
            value={slot.id ? slot.kind + ':' + slot.id : ''} disabled={loading}
            options={[{ label: t('createAd.directChooseMaterial'), value: '' },
              ...accountAssets.targetMaterials.map(item => ({ label: materialLabel(item, t, slots.find(saved => saved.id === item.id && saved.kind === item.kind)?.name), value: item.kind + ':' + item.id })),
              ...(slot.id && !accountAssets.targetMaterials.some(item => item.id === slot.id && item.kind === slot.kind)
                ? [{ label: materialLabel(slot, t), value: slot.kind + ':' + slot.id }] : [])
            ]}
            onChange={value => {
              const asset = accountAssets.targetMaterials.find(item => item.kind + ':' + item.id === value);
              const materials = [...slots];
              materials[index] = asset ? { id: asset.id, kind: asset.kind, name: asset.name } : { id: '', kind: 'image' };
              updateAccountMaterials(accountId, materials);
            }} />
          <button type="button" className="create-ad-material-action" disabled={loading || uploading !== null || !accountId}
            onClick={() => void upload(accountId, index, slots)}>{uploading === accountId ? t('createAd.uploadingMaterial') : t('createAd.uploadMaterial')}</button>
          </div>
          {api.format !== 'single' ? <button type="button" className="create-ad-material-action remove" disabled={loading}
            onClick={() => updateAccountMaterials(accountId, slots.filter((_, i) => i !== index))}>{t('common.remove')}</button> : null}
        </div>)}
        {api.format !== 'single' ? <button type="button" className="create-ad-material-action" disabled={loading || slots.length >= 10}
          onClick={() => updateAccountMaterials(accountId, [...slots, { kind: 'image', id: '' }])}>{t('common.add')}</button> : null}
      </div>;
    })}
    {uploadError ? <p role="alert" className="create-ad-inspection-message">{uploadError}</p> : null}
    {uploadResults.length > 0 ? <div role="status">{uploadResults.map((result, index) =>
      <p className="section-note create-ad-upload-result" style={{ animationDelay: `${index * 180}ms` }} key={result.accountId}>{result.accountId.replace(/^act_/, '')}：{result.name} · {t(result.messageKey)}</p>
    )}</div> : null}
  </div>;
}

function materialLabel(
  asset: { id: string; kind: 'image' | 'video'; name?: string; width?: number; height?: number },
  t: (key: string) => string,
  savedName?: string
): string {
  const readable = (name?: string) => {
    const value = name?.trim();
    return value && value !== asset.id && !/^\d+$/.test(value) ? value : '';
  };
  const name = readable(asset.name) || readable(savedName)
    || t(asset.kind === 'image' ? 'createAd.unnamedImage' : 'createAd.unnamedVideo');
  const dimensions = asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : '';
  return `${asset.kind === 'image' ? '▧' : '▶'} ${name}${dimensions} / ${asset.id.slice(-8)}`;
}

export function CreateAdRegionInput({
  values,
  onCommit
}: {
  values: string[];
  onCommit(values: string[]): void;
}) {
  const { t } = useTranslation();
  const externalValue = formatRegionDisplayValue(values);
  const [draft, setDraft] = useState(externalValue);

  useEffect(() => {
    setDraft(externalValue);
  }, [externalValue]);

  return (
    <label className="field">
      <span>{t('createAd.region')}</span>
      <input
        type="text"
        value={draft}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={() => onCommit(splitRegionTokens(draft))}
      />
    </label>
  );
}

function formatRegionDisplayValue(values: string[]): string {
  try {
    return mapAdsManagerRegionCodesToChineseNames(values).join('、');
  } catch {
    return values.join('、');
  }
}

export function CreateAdDetailedTargetingInput({
  values,
  preserveIds = false,
  onCommit
}: {
  values: AdsManagerDetailedTargetingTarget[];
  preserveIds?: boolean;
  onCommit(values: AdsManagerDetailedTargetingTarget[]): void;
}) {
  const { t } = useTranslation();
  return (
    <label className="field">
      <span>{t('createAd.detailedTargeting')}</span>
      <input
        type="text"
        defaultValue={formatCreateAdSuggestedAudienceDetailedTargeting(values)}
        onBlur={(event) => onCommit(
          parseCreateAdSuggestedAudienceDetailedTargetingText(event.currentTarget.value, preserveIds ? values : [])
        )}
      />
    </label>
  );
}

function selectObjective(
  createAdObjective: CreateAdObjective,
  onConfigChange: (patch: Partial<AutomationConfig>) => void
): void {
  onConfigChange({
    createAdObjective,
    ...(createAdObjective === 'sales'
      ? { createAdConversionLocation: 'website' as const, createAdCallToAction: 'LEARN_MORE' as const }
      : { createAdConversionLocation: 'instagram-or-facebook' as const, createAdPerformanceGoal: 'page-visits' as const, createAdCallToAction: 'VISIT_PROFILE' as const })
  });
}

function buildApiAssetOptions(
  assets: Array<{ id: string; name: string }>,
  selectedId: string,
  selectedName: string
): Array<{ label: string; value: string }> {
  const options = assets.map((asset) => ({
    label: `${asset.name} / ${asset.id}`,
    value: asset.id
  }));
  const normalizedSelectedId = selectedId.trim();
  if (normalizedSelectedId && !assets.some((asset) => asset.id === normalizedSelectedId)) {
    options.unshift({
      label: `${selectedName.trim() || normalizedSelectedId} / ${normalizedSelectedId}`,
      value: normalizedSelectedId
    });
  }
  return options;
}
