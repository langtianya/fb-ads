// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MetaPreflightReport, TaskResult } from '../../shared/types.js';
import i18n from '../i18n/index.js';
import { PreflightPanel } from './preview/PreflightPanel.js';
import { ResultsPanel } from './results/ResultsPanel.js';

afterEach(cleanup);

describe('diagnostic content i18n', () => {
  it('keeps preflight diagnostics visible while translating status badges', async () => {
    const report = Object.freeze({
      checkedAt: '2026-07-18T08:00:00.000Z',
      ok: false,
      checks: Object.freeze([
        Object.freeze({ id: 'success', label: '基础配置', status: 'success', message: '配置字段完整', detail: '字段已通过校验' }),
        Object.freeze({ id: 'warning', label: '广告账户', status: 'warning', message: '账户状态需要确认', detail: '' }),
        Object.freeze({ id: 'failed', label: '源对象', status: 'failed', message: '无法读取源广告', detail: '请检查账户权限' }),
        Object.freeze({ id: 'skipped', label: '规则模板', status: 'skipped', message: '前置检查失败，已跳过', detail: '未执行规则检查' })
      ]),
      summary: Object.freeze({ success: 1, warning: 1, failed: 1, skipped: 1 })
    }) as unknown as MetaPreflightReport;
    const snapshot = JSON.stringify(report);
    const view = render(<PreflightPanel accounts={[]} selectedIds={[]} report={report} />);

    expect(screen.getByText('无法读取源广告')).toBeTruthy();
    expect(screen.getByText('请检查账户权限')).toBeTruthy();
    expect(screen.getByText('-')).toBeTruthy();

    await i18n.changeLanguage('en-US');
    view.rerender(<PreflightPanel accounts={[]} selectedIds={[]} report={report} />);

    for (const text of ['基础配置', '配置字段完整', '字段已通过校验', '广告账户', '账户状态需要确认', '源对象', '无法读取源广告', '请检查账户权限', '规则模板', '前置检查失败，已跳过', '未执行规则检查']) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(Array.from(view.container.querySelectorAll('.check-badge'), (element) => element.textContent)).toEqual([
      'Passed',
      'Warning',
      'Failed',
      'Skipped'
    ]);
    expect(screen.queryByText('See Logs for details.')).toBeNull();
    expect(JSON.stringify(report)).toBe(snapshot);
  });

  it('keeps result diagnostics visible after switching to English', async () => {
    const results = Object.freeze([
      Object.freeze({
        taskId: 'task-1',
        index: 1,
        accountId: 'act_123',
        status: 'failed',
        sourceName: '源广告',
        sourceId: '120-source',
        newObjectId: '',
        completedSteps: '已创建广告系列和广告组',
        failedStep: '配置广告',
        errorMessage: '广告账户无权使用该 Pixel',
        suggestedAction: '请检查 Pixel 授权后重试',
        manualReview: true,
        startedAt: '2026-07-18T08:00:00.000Z',
        finishedAt: '2026-07-18T08:01:00.000Z'
      }),
      Object.freeze({
        taskId: 'task-2',
        index: 2,
        accountId: 'act_456',
        status: 'success',
        sourceName: '源广告',
        sourceId: '120-source',
        newObjectId: '120-new',
        completedSteps: '',
        failedStep: '',
        errorMessage: '',
        suggestedAction: '',
        manualReview: false,
        startedAt: '2026-07-18T08:00:00.000Z',
        finishedAt: '2026-07-18T08:01:00.000Z'
      })
    ]) as unknown as TaskResult[];
    const snapshot = JSON.stringify(results);
    const view = render(<ResultsPanel accounts={[]} selectedIds={[]} results={results} />);

    await i18n.changeLanguage('en-US');
    view.rerender(<ResultsPanel accounts={[]} selectedIds={[]} results={results} />);

    for (const text of ['已创建广告系列和广告组', '配置广告', '广告账户无权使用该 Pixel', '请检查 Pixel 授权后重试']) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByText('Completed')).toBeTruthy();
    expect(screen.getByText('Failed Step')).toBeTruthy();
    expect(screen.getAllByText('-')).toHaveLength(5);
    expect(screen.queryByText('The task failed.')).toBeNull();
    expect(screen.queryByText('Action required')).toBeNull();
    expect(JSON.stringify(results)).toBe(snapshot);
  });
});
