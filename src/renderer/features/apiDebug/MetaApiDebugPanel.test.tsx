// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MetaApiDebugEntry } from '../../../shared/types.js';
import { MetaApiDebugPanel } from './MetaApiDebugPanel.js';

describe('MetaApiDebugPanel', () => {
  afterEach(cleanup);
  const externalStatus = { kind: 'listening', port: 17321, error: '' } as const;
  it('shows requests, preserves a manual selection, copies and clears', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const onClear = vi.fn();
    const onSend = vi.fn().mockResolvedValue(undefined);
    const view = render(<MetaApiDebugPanel accounts={[]} selectedIds={[]} entries={[entry('one', '/first')]} externalStatus={externalStatus} onClear={onClear} onSend={onSend} />);
    expect(screen.getByText('/first')).toBeTruthy();
    expect(screen.getAllByText('用户 Token')).toHaveLength(2);

    view.rerender(<MetaApiDebugPanel accounts={[]} selectedIds={[]} entries={[entry('one', '/first'), entry('two', '/second')]} externalStatus={externalStatus} onClear={onClear} onSend={onSend} />);
    fireEvent.click(screen.getByText('/first'));
    view.rerender(<MetaApiDebugPanel accounts={[]} selectedIds={[]} entries={[entry('one', '/first'), entry('two', '/second'), entry('three', '/third')]} externalStatus={externalStatus} onClear={onClear} onSend={onSend} />);
    expect(view.container.querySelector('.api-debug-list button.active code')?.textContent).toBe('/first');

    const copyButton = screen.getByRole('button', { name: '复制脱敏 JSON' });
    const clearButton = screen.getByRole('button', { name: '清空' });
    expect(copyButton.className).toBe('secondary-action-button');
    expect(clearButton.className).toBe('danger-action-button');
    expect(copyButton.getAttribute('type')).toBe('button');
    expect(clearButton.getAttribute('type')).toBe('button');
    fireEvent.click(copyButton);
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('"id": "one"'));
    fireEvent.click(clearButton);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('sends GET or POST with only the entered URL and shows validation errors', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    const view = render(<MetaApiDebugPanel accounts={[]} selectedIds={[]} entries={[]} externalStatus={externalStatus} onClear={vi.fn()} onSend={onSend} />);
    const sendButton = view.container.querySelector<HTMLButtonElement>('button[type="submit"]')!;

    fireEvent.click(sendButton);
    expect(view.container.querySelector('[role="alert"]')?.textContent).toContain('请输入');
    fireEvent.change(view.container.querySelector('select')!, { target: { value: 'POST' } });
    fireEvent.change(view.container.querySelector('input')!, { target: { value: '/me/permissions?fields=id' } });
    fireEvent.click(sendButton);
    await waitFor(() => expect(onSend).toHaveBeenCalledWith({ method: 'POST', url: '/me/permissions?fields=id' }));
  });

  it('shows an authenticated external connection and marks external requests', () => {
    const externalEntry = { ...entry('external', '/ad'), source: 'external' as const };
    render(
      <MetaApiDebugPanel
        accounts={[]}
        selectedIds={[]}
        entries={[externalEntry]}
        externalStatus={{ kind: 'connected', port: 17321, error: '' }}
        onClear={vi.fn()}
        onSend={vi.fn()}
      />
    );
    expect(screen.getByText('调试接口已连接')).toBeTruthy();
    expect(screen.getByText('127.0.0.1:17321')).toBeTruthy();
    expect(screen.getByText('调试接口')).toBeTruthy();
  });

  it.each([
    { kind: 'disabled', port: null, error: '' },
    { kind: 'listening', port: 17321, error: '' },
    { kind: 'authentication-not-configured', port: 17321, error: '' },
    { kind: 'error', port: 17321, error: '端口占用' }
  ] as const)('hides the external interface before authentication: $kind', (status) => {
    render(
      <MetaApiDebugPanel
        accounts={[]}
        selectedIds={[]}
        entries={[]}
        externalStatus={status}
        onClear={vi.fn()}
        onSend={vi.fn()}
      />
    );
    expect(document.querySelector('.external-graph-api-status')).toBeNull();
    expect(screen.queryByText('127.0.0.1:17321')).toBeNull();
  });
});

function entry(id: string, path: string): MetaApiDebugEntry {
  return { id, sequence: Number(id.length), attempt: 1, tokenContext: 'user', startedAt: '2026-07-18T00:00:00.000Z', finishedAt: '2026-07-18T00:00:00.010Z', durationMs: 10, method: 'GET', path, url: `https://graph.facebook.com${path}`, requestHeaders: {}, requestPayload: {}, status: 200, statusText: 'OK', responseHeaders: {}, responseBody: { id }, networkError: '' };
}
