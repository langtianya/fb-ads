import { describe, expect, it, vi } from 'vitest';
import {
  UNTRUSTED_IPC_ERROR,
  assertTrustedIpcEvent,
  createTrustedRendererPolicy,
  formatUrlForSecurityLog,
  installMainWindowSecurity
} from './electronSecurity.js';

describe('trusted renderer policy', () => {
  it('accepts the exact development entry and hash-only navigation', () => {
    const policy = createTrustedRendererPolicy('http://127.0.0.1:5173/app?mode=dev');

    expect(policy.isTrustedUrl('http://127.0.0.1:5173/app?mode=dev')).toBe(true);
    expect(policy.isTrustedUrl('http://127.0.0.1:5173/app?mode=dev#/settings')).toBe(true);
  });

  it.each([
    'https://graph.facebook.com/',
    'http://127.0.0.1:5174/app?mode=dev',
    'http://localhost:5173/app?mode=dev',
    'http://127.0.0.1:5173/other?mode=dev',
    'http://127.0.0.1:5173/app?mode=other',
    'not a url'
  ])('rejects an untrusted development URL: %s', (url) => {
    expect(createTrustedRendererPolicy('http://127.0.0.1:5173/app?mode=dev').isTrustedUrl(url)).toBe(false);
  });

  it('accepts only the exact packaged file entry apart from its hash', () => {
    const policy = createTrustedRendererPolicy('file:///D:/app/resources/renderer/index.html');

    expect(policy.isTrustedUrl('file:///D:/app/resources/renderer/index.html#/run')).toBe(true);
    expect(policy.isTrustedUrl('file:///D:/app/resources/renderer/other.html')).toBe(false);
    expect(policy.isTrustedUrl('file:///D:/app/resources/renderer/index.html?debug=1')).toBe(false);
  });
});

describe('main window security', () => {
  it('blocks untrusted navigation, redirects, and every new window', () => {
    const listeners = new Map<string, (...args: any[]) => void>();
    let openHandler: ((details: { url: string }) => { action: string }) | undefined;
    const warning = vi.fn();
    const window = {
      webContents: {
        on: vi.fn((name: string, listener: (...args: any[]) => void) => listeners.set(name, listener)),
        setWindowOpenHandler: vi.fn((handler: typeof openHandler) => { openHandler = handler; })
      }
    };
    installMainWindowSecurity(
      window as never,
      createTrustedRendererPolicy('http://127.0.0.1:5173/'),
      { info: vi.fn(), warning, error: vi.fn() }
    );

    const trustedEvent = { preventDefault: vi.fn() };
    listeners.get('will-navigate')?.(trustedEvent, 'http://127.0.0.1:5173/#/settings');
    expect(trustedEvent.preventDefault).not.toHaveBeenCalled();

    for (const eventName of ['will-navigate', 'will-redirect']) {
      const event = { preventDefault: vi.fn() };
      listeners.get(eventName)?.(event, 'https://evil.example/path?token=secret#value');
      expect(event.preventDefault).toHaveBeenCalledOnce();
    }
    expect(openHandler?.({ url: 'https://evil.example/new' })).toEqual({ action: 'deny' });
    expect(warning).toHaveBeenCalledTimes(3);
  });

  it('omits query and hash contents from security logs', () => {
    expect(formatUrlForSecurityLog('https://example.com/path?access_token=secret#token')).toBe(
      'https://example.com/path?[OMITTED]#[OMITTED]'
    );
    expect(formatUrlForSecurityLog('invalid')).toBe('[INVALID URL]');
  });
});

describe('IPC sender validation', () => {
  function fixture() {
    const mainFrame = { url: 'http://127.0.0.1:5173/#/home' };
    const webContents = { isDestroyed: () => false, mainFrame };
    const mainWindow = { isDestroyed: () => false, webContents };
    const context = {
      getMainWindow: () => mainWindow,
      rendererPolicy: createTrustedRendererPolicy('http://127.0.0.1:5173/')
    };
    return { mainFrame, webContents, mainWindow, context };
  }

  it('allows the trusted main frame of the current main window', () => {
    const { mainFrame, webContents, context } = fixture();
    expect(() => assertTrustedIpcEvent({ sender: webContents, senderFrame: mainFrame } as never, context as never)).not.toThrow();
  });

  it.each(['missing-window', 'destroyed-window', 'destroyed-contents', 'other-sender', 'missing-frame', 'child-frame', 'detached-frame', 'external-url'])('rejects %s', (scenario) => {
    const { mainFrame, webContents, mainWindow, context } = fixture();
    const event = { sender: webContents, senderFrame: mainFrame };
    if (scenario === 'missing-window') context.getMainWindow = () => null as never;
    if (scenario === 'destroyed-window') mainWindow.isDestroyed = () => true;
    if (scenario === 'destroyed-contents') webContents.isDestroyed = () => true;
    if (scenario === 'other-sender') event.sender = { isDestroyed: () => false, mainFrame } as never;
    if (scenario === 'missing-frame') event.senderFrame = null as never;
    if (scenario === 'child-frame') event.senderFrame = { url: mainFrame.url } as never;
    if (scenario === 'detached-frame') Object.defineProperty(mainFrame, 'url', { get: () => { throw new Error('frame detached'); } });
    if (scenario === 'external-url') mainFrame.url = 'https://evil.example/';

    expect(() => assertTrustedIpcEvent(event as never, context as never)).toThrow(UNTRUSTED_IPC_ERROR);
  });
});
