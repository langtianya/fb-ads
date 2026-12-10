// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { CreateAdControls } from './features/createAd/CreateAdControls.js';
import { defaultAutomationConfig } from '../shared/defaultConfig.js';
import i18n from './i18n/index.js';
afterEach(() => { cleanup(); void i18n.changeLanguage('zh-CN'); });
const assets = { account: { id: 'act_target', name: 'Target' }, pages: [], pixels: [],
  targetMaterials: [{ kind: 'image' as const, id: 'image-1', name: 'Image' }, { kind: 'video' as const, id: 'video-1', name: 'Video' }] };
describe('direct creation form', () => {
  it.each(['zh-CN', 'en-US'])('retains material names across selection, loading and unnamed query results in %s', async language => {
    await i18n.changeLanguage(language);
    const config = defaultAutomationConfig();
    const change = vi.fn();
    const queried = { ...assets, targetMaterials: [
      { kind: 'image' as const, id: 'hash-12345678', name: '产品图.png', width: 1080, height: 1080 },
      { kind: 'image' as const, id: 'hash-87654321', name: '123456789012345' },
      { kind: 'image' as const, id: 'hash-11223344', name: '2026.png' }
    ] };
    const { rerender } = render(<CreateAdControls config={config} onConfigChange={change} apiAssets={queried} />);
    expect(screen.getByRole('option', { name: '▧ 产品图.png · 1080×1080 / 12345678' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: `▧ ${i18n.t('createAd.unnamedImage')} / 87654321` })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '▧ 2026.png / 11223344' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(i18n.t('createAd.creative') + ' 1'), { target: { value: 'image:hash-12345678' } });
    const next = { ...config, ...change.mock.calls.at(-1)![0] };
    expect(next.createAdApi.materials[0]).toEqual({ id: 'hash-12345678', kind: 'image', name: '产品图.png' });
    rerender(<CreateAdControls config={next} onConfigChange={change} apiAssetsLoading />);
    expect(screen.getByRole('option', { name: '▧ 产品图.png / 12345678' })).toBeInTheDocument();
    expect(screen.getByLabelText(i18n.t('createAd.creative') + ' 1')).toBeDisabled();
    rerender(<CreateAdControls config={next} onConfigChange={change} apiAssets={{ ...queried, targetMaterials: [{ ...queried.targetMaterials[0]!, name: '123456789012345' }] }} />);
    expect(screen.getByRole('option', { name: '▧ 产品图.png · 1080×1080 / 12345678' })).toBeInTheDocument();
  });
  it('shows the uploaded filename in the selected option before querying again', async () => {
    window.fbAdsAutomation = { uploadCreateAdMaterial: vi.fn().mockResolvedValue([
      { accountId: 'act_1', asset: { id: 'uploaded-hash', kind: 'image', name: '新素材.png', uploadOutcome: 'uploaded' } }
    ]) } as unknown as typeof window.fbAdsAutomation;
    function Form() {
      const [config, setConfig] = useState(() => {
        const value = defaultAutomationConfig();
        value.createAdApi.targetAccountId = 'act_1';
        return value;
      });
      return <CreateAdControls config={config} onConfigChange={patch => setConfig(previous => ({ ...previous, ...patch }))} />;
    }
    render(<Form />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '上传' })));
    expect(screen.getByRole('option', { name: '▧ 新素材.png / ded-hash' })).toBeInTheDocument();
    expect(screen.getByLabelText('素材 1')).toHaveValue('image:uploaded-hash');
  });
  it.each(['zh-CN', 'en-US'])('shows each account match/upload result without size advice in %s', async language => {
    await i18n.changeLanguage(language);
    const upload = vi.fn()
      .mockResolvedValueOnce([{ accountId: 'act_1', asset: { id: 'old', kind: 'image', name: 'image', uploadOutcome: 'matched' } }])
      .mockResolvedValueOnce([{ accountId: 'act_2', asset: { id: 'act2-new', kind: 'image', name: 'image', uploadOutcome: 'uploaded' } }]);
    window.fbAdsAutomation = { uploadCreateAdMaterial: upload } as unknown as typeof window.fbAdsAutomation;
    const config = defaultAutomationConfig();
    config.createAdApi.targetAccountId = 'act_1';
    config.targetAccountIds = ['act_1', 'act_2'];
    render(<CreateAdControls config={config} onConfigChange={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: i18n.t('createAd.uploadMaterial') })[0]!));
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: i18n.t('createAd.uploadMaterial') })[1]!));
    expect(upload).toHaveBeenNthCalledWith(1, expect.objectContaining({ targetAccountIds: ['act_1'], accountId: 'act_1' }));
    expect(upload).toHaveBeenNthCalledWith(2, expect.objectContaining({ targetAccountIds: ['act_2'], accountId: 'act_2' }));
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(`1：image · ${i18n.t('createAd.imageMatched')}`);
    expect(status).toHaveTextContent(`2：image · ${i18n.t('createAd.imageUploaded')}`);
    expect(status).not.toHaveTextContent('720');
    expect(status.querySelectorAll('p')).toHaveLength(2);
  });
  it('discards upload completion after the target account changes', async () => {
    let finish!: (result: Array<{ accountId: string; asset: { id: string; kind: 'image'; name: string } }>) => void;
    window.fbAdsAutomation = { uploadCreateAdMaterial: vi.fn(() => new Promise(resolve => { finish = resolve; })) } as unknown as typeof window.fbAdsAutomation;
    const config = defaultAutomationConfig();
    config.createAdApi.targetAccountId = 'act_1';
    const change = vi.fn();
    const busy = vi.fn();
    const { rerender } = render(<CreateAdControls config={config} onConfigChange={change} onUploadBusyChange={busy} />);
    fireEvent.click(screen.getByRole('button', { name: '上传' }));
    expect(busy).toHaveBeenCalledWith(true);
    rerender(<CreateAdControls config={{ ...config, createAdApi: { ...config.createAdApi, targetAccountId: 'act_2' } }} onConfigChange={change} onUploadBusyChange={busy} />);
    await act(async () => finish([{ accountId: 'act_1', asset: { id: 'hash1', kind: 'image', name: 'image' } }]));
    expect(change).not.toHaveBeenCalled();
    expect(busy).toHaveBeenLastCalledWith(false);
  });
  it('retains successful account uploads when a later upload fails', async () => {
    window.fbAdsAutomation = { uploadCreateAdMaterial: vi.fn().mockResolvedValue([
      { accountId: 'act_1', asset: { id: 'hash1', kind: 'image', name: 'image' } },
      { accountId: 'act_2', error: 'Upload failed' }
    ]) } as unknown as typeof window.fbAdsAutomation;
    const config = defaultAutomationConfig();
    config.createAdApi.targetAccountId = 'act_1';
    config.targetAccountIds = ['act_1', 'act_2'];
    const change = vi.fn();
    render(<CreateAdControls config={config} onConfigChange={change} />);
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: '上传' })[0]!));
    expect(change).toHaveBeenCalledWith(expect.objectContaining({
      createAdApi: expect.objectContaining({ materials: [{ id: 'hash1', kind: 'image', name: 'image' }] }),
      createAdAccounts: expect.objectContaining({ act_1: expect.objectContaining({ materials: [{ id: 'hash1', kind: 'image', name: 'image' }] }) })
    }));
    expect(screen.getByRole('alert')).toHaveTextContent('act_2: Upload failed');
  });
  it.each(['zh-CN', 'en-US'])('lets users choose materials and edit text without source recognition in %s', async language => {
    await i18n.changeLanguage(language);
    const change = vi.fn();
    const config = defaultAutomationConfig();
    render(<CreateAdControls config={config} onConfigChange={change} apiAssets={assets} />);
    expect(screen.queryByRole('button', { name: /识别|Inspect/ })).not.toBeInTheDocument();
    const format = screen.getByLabelText(language === 'en-US' ? 'Creative format' : '素材格式');
    fireEvent.change(format, { target: { value: 'carousel' } });
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ createAdApi: expect.objectContaining({ format: 'carousel' }) }));
    const material = screen.getByRole('combobox', { name: /素材 1|Creative 1|Material 1/i });
    fireEvent.change(material, { target: { value: 'video:video-1' } });
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ createAdApi: expect.objectContaining({ materials: [{ id: 'video-1', kind: 'video', name: 'Video' }] }) }));
    for (const text of [i18n.t('createAd.headline'), i18n.t('createAd.description')]) {
      const field = screen.getByLabelText(text);
      expect(field).not.toHaveAttribute('readonly');
      fireEvent.change(field, { target: { value: 'Edited' } });
    }
    expect(screen.getByLabelText(i18n.t('createAd.callToAction'))).not.toBeDisabled();
  });
  it('adds and removes material slots and truncates when switching to single', () => {
    function Form() {
      const [config, setConfig] = useState(defaultAutomationConfig());
      return <CreateAdControls config={config} apiAssets={assets} onConfigChange={patch => setConfig({ ...config, ...patch })} />;
    }
    render(<Form />);
    fireEvent.change(screen.getByLabelText('素材格式'), { target: { value: 'carousel' } });
    fireEvent.click(screen.getByRole('button', { name: '添加' }));
    expect(screen.getAllByRole('combobox', { name: /素材 \d/ })).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('素材格式'), { target: { value: 'single' } });
    expect(screen.getAllByRole('combobox', { name: /素材 \d/ })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: '添加' })).not.toBeInTheDocument();
  });
  it.each(['zh-CN', 'en-US'])('keeps the supported CTA when switching Page goals in %s', async language => {
    await i18n.changeLanguage(language);
    function Form() {
      const [config, setConfig] = useState(defaultAutomationConfig());
      return <CreateAdControls config={config} apiAssets={assets} onConfigChange={patch => setConfig({ ...config, ...patch })} />;
    }
    render(<Form />);
    const goal = screen.getByLabelText(i18n.t('createAd.performanceGoal'));
    expect(goal).toHaveValue('page-visits');
    const cta = screen.getByLabelText(i18n.t('createAd.callToAction'));
    expect(cta).toHaveValue('VISIT_PROFILE');
    expect(cta).toHaveTextContent(i18n.t('createAd.visitFacebookPage'));
    expect(screen.queryByLabelText(i18n.t('createAd.websiteUrl'))).not.toBeInTheDocument();
    expect(cta.querySelector('option[value="VISIT_PAGES_FEED"]')).toBeNull();
    fireEvent.change(goal, { target: { value: 'page-likes' } });
    expect(goal).toHaveValue('page-likes');
    expect(cta).toHaveValue('LIKE_PAGE');
    fireEvent.change(goal, { target: { value: 'page-visits' } });
    expect(cta).toHaveValue('VISIT_PROFILE');
    fireEvent.focus(cta);
    expect(cta.closest('label')).toHaveClass('field');
    fireEvent.change(screen.getByLabelText(i18n.t('createAd.conversionLocation')), { target: { value: 'website' } });
    expect(cta).toHaveValue('LEARN_MORE');
    expect(screen.getByLabelText(i18n.t('createAd.websiteUrl'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: i18n.t('createAd.engagement') }));
    expect(cta).toHaveValue('VISIT_PROFILE');
  });
  it('disables material changes while loading', () => {
    render(<CreateAdControls config={defaultAutomationConfig()} onConfigChange={() => {}} apiAssetsLoading />);
    expect(screen.getByLabelText('素材格式')).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /素材 1/ })).toBeDisabled();
  });
});
