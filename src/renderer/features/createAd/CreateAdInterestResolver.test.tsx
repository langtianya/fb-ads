// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../../shared/defaultConfig.js';
import { CreateAdInterestResolver } from './CreateAdInterestResolver.js';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { resolvedLanguage: 'en-US' } }) }));
const target = { name: 'Running', id: '', uniqueId: '', type: 'interests', category: 'interest' as const };
const candidate = { ...target, id: '12345', uniqueId: 'interests.12345' };
const config = { ...defaultAutomationConfig(), createAdSuggestedAudienceDetailedTargeting: [target] };
afterEach(() => { cleanup(); Reflect.deleteProperty(window, 'fbAdsAutomation'); });

describe('interest resolver', () => {
  it('shows candidates and commits the selected ID instead of guessing', async () => {
    const search = vi.fn().mockResolvedValue([candidate, { ...candidate, id: '67890', name: 'Trail running' }]);
    Object.assign(window, { fbAdsAutomation: { searchCreateAdInterests: search } });
    const onChange = vi.fn();
    render(<CreateAdInterestResolver config={config} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button'));
    const select = await screen.findByRole('combobox');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(select, { target: { value: '12345' } });
    expect(onChange).toHaveBeenCalledWith([candidate]);
    expect(search).toHaveBeenCalledWith(config, 'Running');
  });

  it('disables duplicate requests and discards stale results after editing', async () => {
    let finish!: (rows: typeof candidate[]) => void;
    Object.assign(window, { fbAdsAutomation: { searchCreateAdInterests: vi.fn(() => new Promise((resolve) => { finish = resolve; })) } });
    const { rerender } = render(<CreateAdInterestResolver config={config} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('button')).toBeDisabled();
    rerender(<CreateAdInterestResolver config={{ ...config, createAdSuggestedAudienceDetailedTargeting: [{ ...target, name: 'Clothing' }] }} onChange={vi.fn()} />);
    finish([candidate]);
    await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it.each([[], new Error('Network unavailable')])('shows empty results or request errors', async (result) => {
    Object.assign(window, { fbAdsAutomation: { searchCreateAdInterests: result instanceof Error
      ? vi.fn().mockRejectedValue(result) : vi.fn().mockResolvedValue(result) } });
    render(<CreateAdInterestResolver config={config} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByRole('alert')).toHaveTextContent(result instanceof Error ? 'Network unavailable' : 'No matching interest');
  });
});
