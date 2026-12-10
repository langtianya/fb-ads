import { describe, expect, it } from 'vitest';
import { APP_NAME, formatAppTitle, formatVersionLabel } from './appTitle.js';

describe('app title helpers', () => {
  it('uses the product name', () => {
    expect(APP_NAME).toBe('Facebook广告自动化');
  });

  it('formats a version badge for the header', () => {
    expect(formatVersionLabel('0.1.0')).toBe('v0.1.0');
  });

  it('formats the Electron window title with the app version', () => {
    expect(formatAppTitle('0.1.0')).toBe(`${APP_NAME} v0.1.0`);
  });
});
