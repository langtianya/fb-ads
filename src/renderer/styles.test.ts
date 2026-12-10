import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const expectedStyleImports = [
  'base.css',
  'shell.css',
  'forms.css',
  'copy.css',
  'create-ad.css',
  'authorization.css',
  'accounts.css',
  'proxy.css',
  'rules.css',
  'business-pages.css',
  'workspace.css',
  'preview-debug.css',
  'responsive.css',
] as const;

function readStyle(filename: (typeof expectedStyleImports)[number]): string {
  return readFileSync(new URL(`./styles/${filename}`, import.meta.url), 'utf8');
}

describe('renderer proxy styles', () => {
  it('loads feature-level global styles in a stable order', () => {
    const entryCss = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
    const imports = [...entryCss.matchAll(/@import '\.\/styles\/([^']+)';/g)].map((match) => match[1]);

    expect(imports).toEqual(expectedStyleImports);
    expect(imports.at(-1)).toBe('responsive.css');
  });

  it('renders the proxy latency dot as a 15px solid circle', () => {
    const css = readStyle('proxy.css');

    expect(css).toContain('width: 15px;');
    expect(css).toContain('height: 15px;');
    expect(css).toContain('background: #c7c7cc;');
    expect(css).not.toContain('border: 4px solid #c7c7cc;');
  });

  it('aligns the proxy latency dot with the 32px test button center', () => {
    const css = readStyle('proxy.css');

    expect(css).toContain('align-self: end;');
    expect(css).toContain('margin-bottom: 6px;');
  });

  it('fuses the account summary into the workspace content panel', () => {
    const workspaceContentSource = readFileSync(new URL('./features/workspace/WorkspaceContentPanel.tsx', import.meta.url), 'utf8');
    const css = `${readStyle('accounts.css')}\n${readStyle('workspace.css')}`;

    expect(workspaceContentSource).toContain('function WorkspaceContentPanel');
    expect(workspaceContentSource).not.toContain('has-account-summary');
    expect(css).toContain('.workspace-content-panel');
    expect(css).toContain('.workspace-content-body');
    expect(css).not.toContain('.workspace.has-account-summary');
  });

  it('styles the Facebook authorization status card and lets the expiry wrap', () => {
    const css = readStyle('authorization.css');
    const authStatusRule = css.match(/\.facebook-authorization-status \{[^}]+\}/)?.[0] ?? '';

    expect(css).toContain('.facebook-authorization-card');
    expect(css).toContain('.facebook-authorization-actions');
    expect(css).toContain('.facebook-authorization-user');
    expect(authStatusRule).toContain('overflow-wrap: anywhere;');
    expect(authStatusRule).toContain('white-space: normal;');
    expect(authStatusRule).not.toContain('white-space: nowrap;');
    expect(css).not.toContain('.auth-action-row');
  });

  it('keeps each authorization mode tab at 120px wide', () => {
    const css = readStyle('authorization.css');
    const authModeTabsRule = css.match(/\.auth-mode-tabs \{[^}]+\}/)?.[0] ?? '';

    expect(authModeTabsRule).toContain('grid-template-columns: repeat(3, 120px);');
  });

  it('keeps long status messages from widening the application grid', () => {
    const shellCss = readStyle('shell.css');
    const appShellRule = shellCss.match(/\.app-shell \{[^}]+\}/)?.[0] ?? '';
    const titlebarRule = shellCss.match(/\.titlebar \{[^}]+\}/)?.[0] ?? '';
    const statusbarRule = shellCss.match(/\.statusbar \{[^}]+\}/)?.[0] ?? '';
    const statusTextRule = shellCss.match(/\.statusbar strong \{[^}]+\}/)?.[0] ?? '';

    expect(appShellRule).toContain('grid-template-columns: minmax(0, 1fr);');
    expect(titlebarRule).toContain('min-width: 0;');
    expect(statusbarRule).toContain('min-width: 0;');
    expect(statusTextRule).toContain('min-width: 0;');
    expect(statusTextRule).toContain('overflow: hidden;');
    expect(statusTextRule).toContain('text-overflow: ellipsis;');
  });
});
