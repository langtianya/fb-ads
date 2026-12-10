import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import electronPath from 'electron';
import { describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);

describe('proxy runtime compatibility', () => {
  it('loads undici ProxyAgent inside the Electron main-process runtime', async () => {
    await expect(
      execFileAsync(
        electronPath,
        ['-p', "Boolean(require('undici').ProxyAgent)"],
        {
          cwd: process.cwd(),
          env: {
            ...process.env,
            ELECTRON_RUN_AS_NODE: '1'
          },
          timeout: 10_000,
          windowsHide: true
        }
      )
    ).resolves.toMatchObject({
      stdout: expect.stringContaining('true')
    });
  });
});
