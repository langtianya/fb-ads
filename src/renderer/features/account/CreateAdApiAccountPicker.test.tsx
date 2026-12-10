// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreateAdApiAccountPicker } from './CreateAdApiAccountPicker.js';
import { defaultAutomationConfig } from '../../../shared/defaultConfig.js';

afterEach(cleanup);

describe('CreateAdApiAccountPicker', () => {
  const value = {
    ...defaultAutomationConfig().createAdApi,
    targetAccountId: '',
    targetPageId: 'page-1',
    targetPixelId: 'pixel-1'
  };

  it('uses the shared account picker and field styles', () => {
    const { container } = render(
      <CreateAdApiAccountPicker
        accounts={[{ id: 'act_1', name: 'Account One' }]}
        value={value}
        busy={false}
        onQuery={() => undefined}
        onChange={() => undefined}
      />
    );

    expect(container.querySelector('.account-picker.create-ad-api-account-picker')).toBeInTheDocument();
    expect(container.querySelector('.create-ad-api-account-fields')).toBeInTheDocument();
    expect(container.querySelectorAll('label.field select')).toHaveLength(1);
    expect(screen.getByLabelText('目标广告账户')).toBeInTheDocument();
  });

  it('keeps the shared Page and clears account-specific assets when an account changes', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <CreateAdApiAccountPicker
        accounts={[{ id: 'act_1', name: 'Account One' }]}
        value={value}
        busy={false}
        onQuery={() => undefined}
        onChange={onChange}
      />
    );

    await user.selectOptions(screen.getByLabelText('目标广告账户'), 'act_1');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({
      targetAccountId: 'act_1',
      targetPageId: 'page-1',
      targetPixelId: ''
    }));
  });

  it('disables query and target selector while accounts are loading', () => {
    render(
      <CreateAdApiAccountPicker
        accounts={[]}
        value={value}
        busy
        onQuery={() => undefined}
        onChange={() => undefined}
      />
    );

    expect(screen.getByRole('button', { name: '查询' })).toBeDisabled();
    expect(screen.getByLabelText('目标广告账户')).toBeDisabled();
  });
});
