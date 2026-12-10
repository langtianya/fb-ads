import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const mainSource = readFileSync(new URL('./main.ts', import.meta.url), 'utf8');

describe('main process file logging integration', () => {
  it('registers source-map support before Electron and local application imports', () => {
    const sourceMapImport = mainSource.indexOf("import 'source-map-support/register';");
    const electronImport = mainSource.indexOf("from 'electron'");
    const localImport = mainSource.indexOf("from '../shared/");

    expect(sourceMapImport).toBeGreaterThanOrEqual(0);
    expect(sourceMapImport).toBeLessThan(electronImport);
    expect(sourceMapImport).toBeLessThan(localImport);
  });

  it('records lifecycle events and process-level failures', () => {
    expect(mainSource).toContain("logger.info('应用启动'");
    expect(mainSource).toContain("logger.info('应用已就绪'");
    expect(mainSource).toContain("logger.info('创建主窗口'");
    expect(mainSource).toContain("logger.info('应用即将退出'");
    expect(mainSource).toContain("process.on('uncaughtException'");
    expect(mainSource).toContain("process.on('unhandledRejection'");
  });
});
