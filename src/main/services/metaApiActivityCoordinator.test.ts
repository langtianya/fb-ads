import { describe, expect, it } from 'vitest';
import { MetaApiActivityCoordinator } from './metaApiActivityCoordinator.js';

describe('MetaApiActivityCoordinator', () => {
  it('rejects Meta API execution while an asset summary is loading', () => {
    const coordinator = new MetaApiActivityCoordinator();
    coordinator.begin('asset-summary');

    expect(() => coordinator.begin('execution')).toThrow(
      '账户资产概览正在加载，请等待完成后再执行 Meta API 任务'
    );
  });

  it('rejects an asset summary while Meta API execution is active', () => {
    const coordinator = new MetaApiActivityCoordinator();
    coordinator.begin('execution');

    expect(() => coordinator.begin('asset-summary')).toThrow(
      'Meta API 任务正在执行，请等待完成后再加载账户资产概览'
    );
  });

  it('releases only the matching activity', () => {
    const coordinator = new MetaApiActivityCoordinator();
    coordinator.begin('execution');
    coordinator.end('asset-summary');
    expect(coordinator.current).toBe('execution');

    coordinator.end('execution');
    expect(coordinator.current).toBeNull();
  });

  it('rejects every query and debug request while execution is active', () => {
    const coordinator = new MetaApiActivityCoordinator();
    coordinator.begin('execution');

    expect(() => coordinator.begin('query')).toThrow('Meta API 任务正在执行');
    expect(() => coordinator.begin('debug')).toThrow('Meta API 任务正在执行');
    expect(() => coordinator.begin('asset-summary')).toThrow('Meta API 任务正在执行');
  });

  it('does not start execution while another Graph request is active', () => {
    const coordinator = new MetaApiActivityCoordinator();
    coordinator.begin('query');

    expect(() => coordinator.begin('execution')).toThrow('已有 Meta API 请求正在处理');
  });
});
