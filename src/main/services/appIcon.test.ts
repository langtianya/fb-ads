import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveAppIconPath } from './appIcon.js';

describe('resolveAppIconPath', () => {
  it('uses icon.ico from the Electron app root on Windows', () => {
    expect(resolveAppIconPath('D:\\ws\\other_project\\fb-ads', 'win32')).toBe(
      join('D:\\ws\\other_project\\fb-ads', 'icon.ico')
    );
  });

  it('uses icon.ico from resources for packaged Windows apps', () => {
    expect(
      resolveAppIconPath(
        'C:\\Program Files\\Facebook广告自动化\\resources\\app.asar',
        'win32',
        'C:\\Program Files\\Facebook广告自动化\\resources',
        true
      )
    ).toBe(join('C:\\Program Files\\Facebook广告自动化\\resources', 'icon.ico'));
  });
});
