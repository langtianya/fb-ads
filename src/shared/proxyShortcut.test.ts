import { describe, expect, it } from 'vitest';
import { parseProxyShortcut } from './proxyShortcut.js';

describe('parseProxyShortcut', () => {
  it('parses host:port@username:password pasted into the host field', () => {
    expect(parseProxyShortcut('proxy.example.com:5001@user-123:pass-456')).toEqual({
      host: 'proxy.example.com',
      port: 5001,
      username: 'user-123',
      password: 'pass-456'
    });
  });

  it('parses the existing shortcut format from the reference app', () => {
    expect(parseProxyShortcut('proxy.example.com:5001:user-123:pass-456')).toEqual({
      host: 'proxy.example.com',
      port: 5001,
      username: 'user-123',
      password: 'pass-456'
    });
  });

  it('ignores plain host input', () => {
    expect(parseProxyShortcut('proxy.example.com')).toBeNull();
  });
});
