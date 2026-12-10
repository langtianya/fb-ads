// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../i18n/index.js';
import { CreatedResultsCopyAction } from './CreatedResultsCopyAction.js';

describe('CreatedResultsCopyAction i18n', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN');
  });

  it('updates an empty summary when the language changes', async () => {
    const view = render(<CreatedResultsCopyAction
      summary={{ accountCount: 0, createdResultCount: 0, firstObjectId: '', label: '暂无创建结果可带入' }}
      disabled={false}
      onApply={() => undefined}
    />);
    expect(screen.getByText('暂无创建结果可带入')).toBeTruthy();

    await i18n.changeLanguage('en-US');
    view.rerender(<CreatedResultsCopyAction
      summary={{ accountCount: 0, createdResultCount: 0, firstObjectId: '', label: '暂无创建结果可带入' }}
      disabled={false}
      onApply={() => undefined}
    />);
    expect(screen.getByText('No created results available')).toBeTruthy();
  });
});
