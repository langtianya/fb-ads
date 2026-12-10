import { describe, expect, it } from 'vitest';
import { APP_ID } from './appIdentity.js';

describe('app identity', () => {
  it('uses the Windows app id configured for the packaged app', () => {
    expect(APP_ID).toBe('com.local.fbadsautomation');
  });
});
