import 'source-map-support/register';
import { app, BrowserWindow } from 'electron';
import { join } from 'node:path';
import { APP_ID } from '../shared/appIdentity.js';
import { formatAppTitle } from '../shared/appTitle.js';
import { registerIpcHandlers } from './ipc.js';
import { installMainWindowSecurity, resolveTrustedRendererPolicy } from './electronSecurity.js';
import { resolveAppIconPath } from './services/appIcon.js';
import { createFileLogger, resolveLogDirectory } from './services/fileLogger.js';
import { createMetaApiDebugLogger } from './services/metaApiDebugLogger.js';

let mainWindow: BrowserWindow | null = null;
let ipcHandlersRegistered = false;
let ipcRuntime: { close(): Promise<void> } | null = null;
const logDirectory = resolveLogDirectory({
  packaged: app.isPackaged,
  execPath: process.execPath,
  cwd: process.cwd()
});
const logger = createFileLogger({ logDirectory });
const metaApiDebugLogger = createMetaApiDebugLogger({ logDirectory });

process.on('uncaughtException', (error) => {
  logger.error(error, { event: 'uncaughtException' });
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  if (reason instanceof Error) {
    logger.error(reason, { event: 'unhandledRejection' });
  } else {
    logger.error('主进程发生未处理的 Promise 拒绝', { event: 'unhandledRejection', reason });
  }
  process.exit(1);
});

logger.info('应用启动', {
  version: app.getVersion(),
  packaged: app.isPackaged,
  logDirectory
});

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}

async function createWindow(): Promise<void> {
  logger.info('创建主窗口');
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1180,
    minHeight: 760,
    title: formatAppTitle(app.getVersion()),
    icon: resolveAppIconPath(app.getAppPath(), process.platform, process.resourcesPath, app.isPackaged),
    backgroundColor: '#f5f5f7',
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const rendererHtmlPath = join(__dirname, '../../renderer/index.html');
  const rendererPolicy = resolveTrustedRendererPolicy({
    devServerUrl: process.env.VITE_DEV_SERVER_URL,
    rendererHtmlPath
  });
  installMainWindowSecurity(mainWindow, rendererPolicy, logger);
  if (!ipcHandlersRegistered) {
    ipcRuntime = registerIpcHandlers(logger, metaApiDebugLogger, {
      getMainWindow: () => mainWindow,
      rendererPolicy
    });
    ipcHandlersRegistered = true;
  }

  if (process.env.VITE_DEV_SERVER_URL) {
    await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    await mainWindow.loadFile(rendererHtmlPath);
  }
  logger.info('主窗口已加载');
}

app.whenReady().then(async () => {
  logger.info('应用已就绪');
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('before-quit', () => {
  logger.info('应用即将退出');
  void ipcRuntime?.close();
});

app.on('window-all-closed', () => {
  logger.info('所有窗口已关闭');
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
