// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MetaApiAccountPicker } from './AccountPicker.js';

afterEach(cleanup);

describe('MetaApiAccountPicker', () => {
  it('keeps an account visible when it is deselected', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(
      <MetaApiAccountPicker
        accounts={[
          { id: 'act_1', name: '账户一' },
          { id: 'act_2', name: '账户二' }
        ]}
        selectedIds={['act_1']}
        onQuery={vi.fn()}
        onToggle={onToggle}
        onSelectAll={vi.fn()}
        onInvertSelection={vi.fn()}
        busy={false}
      />
    );

    await user.click(screen.getByRole('checkbox', { name: '账户一 / act_1' }));
    expect(onToggle).toHaveBeenCalledWith('act_1', false);
    expect(screen.getByText('账户一 / act_1')).toBeInTheDocument();
    expect(screen.getByText('账户二 / act_2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /已选择/ })).not.toBeInTheDocument();
  });
});
