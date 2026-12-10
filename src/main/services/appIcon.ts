import { join } from 'node:path';

export function resolveAppIconPath(
  appPath: string,
  platform: NodeJS.Platform = process.platform,
  resourcesPath: string = appPath,
  isPackaged = false
): string {
  const iconFile = platform === 'win32' ? 'icon.ico' : 'icon.png';
  return join(isPackaged ? resourcesPath : appPath, iconFile);
}
