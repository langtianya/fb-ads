import type { BrowserWindow, IpcMainInvokeEvent, WebContents } from 'electron';
import { pathToFileURL } from 'node:url';
import type { FileLogger } from './services/fileLogger.js';

export const UNTRUSTED_IPC_ERROR = '拒绝不可信 IPC 调用';

export interface TrustedRendererPolicy {
  readonly entryUrl: string;
  isTrustedUrl(candidateUrl: string): boolean;
}

export interface IpcSecurityContext {
  getMainWindow(): BrowserWindow | null;
  rendererPolicy: TrustedRendererPolicy;
}

export function createTrustedRendererPolicy(entryUrl: string): TrustedRendererPolicy {
  const trustedUrl = parseUrl(entryUrl);
  if (!trustedUrl) {
    throw new Error('主 Renderer 入口地址无效');
  }
  const normalizedEntryUrl = withoutHash(trustedUrl);

  return {
    entryUrl: normalizedEntryUrl,
    isTrustedUrl(candidateUrl: string): boolean {
      const candidate = parseUrl(candidateUrl);
      return candidate !== null && withoutHash(candidate) === normalizedEntryUrl;
    }
  };
}

export function resolveTrustedRendererPolicy(options: {
  devServerUrl?: string | undefined;
  rendererHtmlPath: string;
}): TrustedRendererPolicy {
  return createTrustedRendererPolicy(
    options.devServerUrl?.trim() || pathToFileURL(options.rendererHtmlPath).href
  );
}

export function installMainWindowSecurity(
  window: BrowserWindow,
  policy: TrustedRendererPolicy,
  logger: FileLogger
): void {
  const rejectNavigation = (event: Electron.Event, targetUrl: string, eventName: string): void => {
    if (policy.isTrustedUrl(targetUrl)) {
      return;
    }
    event.preventDefault();
    logger.warning('阻止主窗口导航到不可信地址', {
      securityEvent: eventName,
      target: formatUrlForSecurityLog(targetUrl)
    });
  };

  window.webContents.on('will-navigate', (event, targetUrl) => {
    rejectNavigation(event, targetUrl, 'will-navigate');
  });
  window.webContents.on('will-redirect', (event, targetUrl) => {
    rejectNavigation(event, targetUrl, 'will-redirect');
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    logger.warning('阻止主窗口创建新窗口', {
      securityEvent: 'window-open',
      target: formatUrlForSecurityLog(url)
    });
    return { action: 'deny' };
  });
}

export function assertTrustedIpcEvent(
  event: IpcMainInvokeEvent,
  context: IpcSecurityContext
): void {
  try {
    const mainWindow = context.getMainWindow();
    if (!mainWindow || mainWindow.isDestroyed()) {
      throw new Error(UNTRUSTED_IPC_ERROR);
    }

    const trustedContents: WebContents = mainWindow.webContents;
    const senderFrame = event.senderFrame;
    if (
      trustedContents.isDestroyed() ||
      event.sender !== trustedContents ||
      !senderFrame ||
      senderFrame !== trustedContents.mainFrame ||
      !context.rendererPolicy.isTrustedUrl(senderFrame.url)
    ) {
      throw new Error(UNTRUSTED_IPC_ERROR);
    }
  } catch {
    throw new Error(UNTRUSTED_IPC_ERROR);
  }
}

export function formatUrlForSecurityLog(value: string): string {
  const url = parseUrl(value);
  if (!url) {
    return '[INVALID URL]';
  }
  const authority = url.protocol === 'file:' ? '' : `//${url.host}`;
  const queryMarker = url.search ? '?[OMITTED]' : '';
  const hashMarker = url.hash ? '#[OMITTED]' : '';
  return `${url.protocol}${authority}${url.pathname}${queryMarker}${hashMarker}`;
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function withoutHash(value: URL): string {
  const normalized = new URL(value.href);
  normalized.hash = '';
  return normalized.href;
}
