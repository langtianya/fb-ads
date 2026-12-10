// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultAutomationConfig } from '../../../shared/defaultConfig.js';
import { CreateAdControls } from './CreateAdControls.js';
const language = vi.hoisted(() => ({ value: 'zh-CN' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({
  i18n: { resolvedLanguage: language.value },
  t: (key: string) => key === 'copy.enhancements' ? (language.value === 'zh-CN' ? '增强' : 'Enhancements') : key
}) }));
afterEach(cleanup);
describe('create enhancement control', () => {
  it.each(['zh-CN', 'en-US'])('toggles both existing settings in %s', (lang) => {
    language.value = lang;
    const config = { ...defaultAutomationConfig() };
    const onConfigChange = vi.fn();
    const { rerender } = render(<CreateAdControls config={config} onConfigChange={onConfigChange} />);
    const label = lang === 'zh-CN' ? '增强' : 'Enhancements';
    fireEvent.click(screen.getByRole('checkbox', { name: label }));
    expect(onConfigChange).toHaveBeenCalledWith({ enableRequiredCreativeEnhancements: false, enableAdvancedCreativeEnhancements: false });
    rerender(<CreateAdControls config={config} onConfigChange={onConfigChange} apiAssetsLoading />);
    expect(screen.getByRole('checkbox', { name: label })).toBeDisabled();
  });
});
