// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n/index.js';
import { ExecutionModeSection } from './ExecutionModeSection.js';

afterEach(async () => { cleanup(); await i18n.changeLanguage('zh-CN'); });

describe('API configuration section', () => {
  it.each(['zh-CN', 'en-US'])('only exposes API configuration and preserves save/disabled behavior in %s', async (language) => {
    await i18n.changeLanguage(language);
    const save = vi.fn();
    const section = <ExecutionModeSection profiles={[]} selectedProfileId="" onProfileChange={vi.fn()} onProfileSave={save} />;
    const { container, rerender } = render(section);
    expect(container).toHaveTextContent('Meta Marketing API');
    expect(container).not.toHaveTextContent(/智纹|Zhiwen/);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    const button = screen.getByRole('button', { name: language === 'zh-CN' ? '保存' : 'Save' });
    await userEvent.hover(button);
    button.focus();
    expect(button).toHaveFocus();
    await userEvent.click(button);
    expect(save).toHaveBeenCalledOnce();
    rerender(<fieldset disabled>{section}</fieldset>);
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByRole('combobox')).toBeDisabled();
  });
});
