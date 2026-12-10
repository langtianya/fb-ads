import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../shared/defaultConfig.js';
import { CopyObjectControls } from './App.js';

describe('CopyObjectControls layout', () => {
  it('renders core copy settings above enhancement toggles in the requested order', () => {
    const config = { ...defaultAutomationConfig(),  };
    const html = renderToStaticMarkup(
      <CopyObjectControls
        config={config}
        onSourceTypeChange={() => undefined}
        onInitialStatusChange={() => undefined}
        onCopyCountChange={() => undefined}
        onCopyInteractionModeChange={() => undefined}
        onNameChange={() => undefined}
        onCreativeEnhancementsChange={() => undefined}
      />
    );

    expect(html.indexOf('copy-object-primary-row')).toBeGreaterThanOrEqual(0);
    expect(html.indexOf('copy-object-mode-row')).toBeGreaterThan(html.indexOf('copy-object-primary-row'));
    expectLabelsInOrder(html, ['层级', '初始状态', '复制数量', '复制方式', '原帖', '非原帖', '增强']);
    expect(html).not.toContain('原贴');
    expect(html).not.toContain('必要增强功能');
    expect(html).not.toContain('进阶素材增强');
  });
});

function expectLabelsInOrder(html: string, labels: string[]) {
  let cursor = -1;

  for (const label of labels) {
    const nextIndex = html.indexOf(label, cursor + 1);
    expect(nextIndex).toBeGreaterThan(cursor);
    cursor = nextIndex;
  }
}
