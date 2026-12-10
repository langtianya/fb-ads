// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExcelBatchSection } from './ExcelBatchSection.js';
const language = vi.hoisted(() => ({ value: 'zh-CN' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { resolvedLanguage: language.value } }) }));
afterEach(cleanup);
describe('Excel batch controls', () => {
  it('shows separate users and resolved Pages after a multi-user import', async () => {
    language.value = 'zh-CN';
    const rows = ['Mike', 'Lindsey'].map(user => ({ rowId: user, accountId: user, accountName: user,
      userName: user, pageId: '', pageName: 'Page', sheetName: 'Data', rowNumber: 1, status: '', remark: '', issue: '' }));
    window.fbAdsAutomation = { importExcelBatch: vi.fn().mockResolvedValue({ importId: 'multi', fileName: 'multi.xlsx', rows, issues: [] }) } as unknown as typeof window.fbAdsAutomation;
    render(<ExcelBatchSection disabled={false} authorizedUserName="Lindsey" onBusyChange={vi.fn()} onMatchedAccounts={vi.fn()}
      onSessionImported={vi.fn().mockResolvedValue({ rows: rows.map(row => ({ ...row, pageId: `page-${row.userName}` })), accounts: [], pagePermissionIssues: [] })} />);
    fireEvent.click(screen.getByRole('button', { name: '导入 Excel' }));
    expect(await screen.findByText('公共主页：Page · page-Mike')).toBeInTheDocument();
    expect(screen.getByText('公共主页：Page · page-Lindsey')).toBeInTheDocument();
    expect(screen.getByText('对应授权用户：Mike')).toBeInTheDocument();
    expect(screen.queryByText('API 授权用户：Lindsey')).not.toBeInTheDocument();
    expect(screen.queryByText(/部分账户尚未匹配/)).not.toBeInTheDocument();
  });
  it.each(['zh-CN', 'en-US'])('displays the resolved Graph ID after matching in %s', async lang => {
    language.value = lang;
    const row = { rowId: 'a', sheetName: 'Data', rowNumber: 3, accountId: 'act_1', accountName: 'A1',
      userName: 'Mike', pageId: '', pageName: 'Yjjpjyh-07', status: '', remark: '', issue: '' };
    window.fbAdsAutomation = { importExcelBatch: vi.fn().mockResolvedValue({
      importId: 'batch', fileName: 'pages.xlsx', issues: [], rows: [row]
    }) } as unknown as typeof window.fbAdsAutomation;
    render(<ExcelBatchSection disabled={false} authorizedUserName="Mike" onBusyChange={vi.fn()}
      onMatchedAccounts={vi.fn().mockResolvedValue({ accounts: [{ id: 'act_1', name: 'A1' }],
        rows: [{ ...row, pageId: '1246362715217656' }], pagePermissionIssues: [] })} />);
    fireEvent.click(screen.getByRole('button', { name: lang === 'zh-CN' ? '导入 Excel' : 'Import Excel' }));
    expect(await screen.findByText(`${lang === 'zh-CN' ? '公共主页' : 'Page'}：Yjjpjyh-07 · 1246362715217656`)).toBeInTheDocument();
    expect(screen.queryByText(/No Page ID was read|未读取到主页 ID/)).not.toBeInTheDocument();
  });
  it('replaces imported records even when the next workbook user does not match', async () => {
    language.value = 'zh-CN';
    const rows = (id: string, userName: string) => [{ rowId: id, accountId: id, accountName: id, userName, pageId: '', pageName: '', issue: '' }];
    window.fbAdsAutomation = { importExcelBatch: vi.fn()
      .mockResolvedValueOnce({ fileName: 'A.xlsx', rows: rows('act_1', 'Mike'), issues: [] })
      .mockResolvedValueOnce({ fileName: 'B.xlsx', rows: rows('act_2', 'Other'), issues: [] }) } as unknown as typeof window.fbAdsAutomation;
    const onImportedAccounts = vi.fn();
    const onMatchedAccounts = vi.fn().mockResolvedValue({ accounts: [], rows: [], pagePermissionIssues: [] });
    render(<ExcelBatchSection disabled={false} authorizedUserName="Mike" onBusyChange={vi.fn()}
      onImportedAccounts={onImportedAccounts} onMatchedAccounts={onMatchedAccounts} />);
    const button = screen.getByRole('button', { name: '导入 Excel' });
    fireEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(onImportedAccounts).toHaveBeenCalledTimes(2));
    expect(onImportedAccounts).toHaveBeenLastCalledWith(rows('act_2', 'Other'));
    expect(onMatchedAccounts).toHaveBeenCalledTimes(1);
  });
  it.each(['zh-CN', 'en-US'])('imports, locks controls during loading and displays errors in %s', async lang => {
    language.value = lang;
    let reject!: (error: Error) => void;
    const importExcelBatch = vi.fn(() => new Promise<never>((_, fail) => { reject = fail; }));
    window.fbAdsAutomation = { importExcelBatch } as unknown as typeof window.fbAdsAutomation;
    const onBusyChange = vi.fn();
    const props = { onBusyChange, disabled: false, authorizedUserName: '', onMatchedAccounts: vi.fn().mockResolvedValue({ accounts: [], rows: [], pagePermissionIssues: [] }) };
    const { rerender } = render(<ExcelBatchSection {...props} />);
    const button = screen.getByRole('button', { name: lang === 'zh-CN' ? '导入 Excel' : 'Import Excel' });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(onBusyChange).toHaveBeenCalledWith(true);
    reject(new Error('file unavailable'));
    await waitFor(() => expect(button).toHaveAttribute('title', 'file unavailable'));
    await waitFor(() => expect(button).toBeEnabled());
    rerender(<ExcelBatchSection {...props} disabled />);
    expect(button).toBeDisabled();
  });

  it('shows imported accounts and warns when the Excel user differs from the API user', async () => {
    language.value = 'zh-CN';
    window.fbAdsAutomation = {
      importExcelBatch: vi.fn().mockResolvedValue({
        importId: 'batch-1', fileName: '养户1.xlsx', issues: [],
        rows: [
          { rowId: 'a', sheetName: 'Sheet1', rowNumber: 3, accountId: 'act_1105226628640539', accountName: 'FCFW-B1', userName: 'Lindsey Gray', pageId: '61590553877833', pageName: 'Yjjpjyh-07', issue: '' },
          { rowId: 'b', sheetName: 'Sheet1', rowNumber: 4, accountId: 'act_1830981554735676', accountName: 'FCFW-B2', userName: 'Lindsey Gray', pageId: '61590553877833', pageName: 'Yjjpjyh-07', issue: '' }
        ]
      })
    } as unknown as typeof window.fbAdsAutomation;
    render(<ExcelBatchSection disabled={false} onBusyChange={vi.fn()} authorizedUserName="Another User" onMatchedAccounts={vi.fn().mockResolvedValue({ accounts: [], rows: [], pagePermissionIssues: [] })} />);
    fireEvent.click(screen.getByRole('button', { name: '导入 Excel' }));
    expect(await screen.findByText('1105226628640539 · FCFW-B1')).toBeInTheDocument();
    expect(screen.getByText('1830981554735676 · FCFW-B2')).toBeInTheDocument();
    expect(screen.getByText('Excel 用户：Lindsey Gray')).toBeInTheDocument();
    expect(screen.getByText('API 授权用户：Another User')).toBeInTheDocument();
    expect(screen.getAllByText('公共主页：Yjjpjyh-07 · 61590553877833')).toHaveLength(2);
    expect(screen.getByRole('alert')).toHaveTextContent('不一致');
    expect(screen.getByRole('alert')).toHaveClass('create-ad-inspection-error');
  });

  it('automatically queries and selects all Excel accounts when the user names match', async () => {
    language.value = 'zh-CN';
    const onMatchedAccounts = vi.fn().mockResolvedValue({ accounts: [
      { id: 'act_998802909636670', name: 'MVDS-D1', account_status: 1 },
      { id: 'act_3082605051929772', name: 'MVDS-D2', account_status: 1 }
    ], pagePermissionIssues: [] });
    window.fbAdsAutomation = {
      importExcelBatch: vi.fn().mockResolvedValue({
        importId: 'batch-2', fileName: 'bm养户.xlsx', issues: [],
        rows: [
          { rowId: 'a', sheetName: 'Sheet1', rowNumber: 3, accountId: 'act_998802909636670', accountName: 'MVDS-D1', userName: 'Mike Lafleur', pageId: '61590553877833', pageName: 'Yjjpjyh-07', issue: '' },
          { rowId: 'b', sheetName: 'Sheet1', rowNumber: 4, accountId: 'act_3082605051929772', accountName: 'MVDS-D2', userName: 'Mike Lafleur', pageId: '61590553877833', pageName: 'Yjjpjyh-07', issue: '' }
        ]
      })
    } as unknown as typeof window.fbAdsAutomation;
    render(<ExcelBatchSection disabled={false} onBusyChange={vi.fn()} authorizedUserName="Mike Lafleur" onMatchedAccounts={onMatchedAccounts} />);
    fireEvent.click(screen.getByRole('button', { name: '导入 Excel' }));
    await waitFor(() => expect(onMatchedAccounts).toHaveBeenCalledTimes(1));
    expect(onMatchedAccounts).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ accountId: 'act_998802909636670' }),
      expect.objectContaining({ accountId: 'act_3082605051929772' })
    ]));
  });
  it('asks for manual Page selection when the Excel record has no Page ID', async () => {
    language.value = 'zh-CN';
    window.fbAdsAutomation = {
      importExcelBatch: vi.fn().mockResolvedValue({
        importId: 'batch-3', fileName: '养户1.xlsx', issues: [],
        rows: [{ rowId: 'a', sheetName: 'Sheet1', rowNumber: 3, accountId: 'act_1105226628640539', accountName: 'FCFW-B1', userName: 'Mike Lafleur', pageId: '', pageName: '', issue: '' }]
      })
    } as unknown as typeof window.fbAdsAutomation;
    render(<ExcelBatchSection disabled={false} onBusyChange={vi.fn()} authorizedUserName="Mike Lafleur" onMatchedAccounts={vi.fn().mockResolvedValue({ accounts: [], rows: [], pagePermissionIssues: [] })} />);
    fireEvent.click(screen.getByRole('button', { name: '导入 Excel' }));
    expect(await screen.findByText('部分账户尚未匹配公共主页，请查看下方具体结果并手动选择。')).toBeInTheDocument();
  });
  it('shows a Page permission error immediately after a matched Excel import', async () => {
    language.value = 'zh-CN';
    window.fbAdsAutomation = { importExcelBatch: vi.fn().mockResolvedValue({
      importId: 'batch-4', fileName: '养户.xlsx', issues: [],
      rows: [{ rowId: 'a', sheetName: 'Sheet1', rowNumber: 3, accountId: 'act_1', accountName: 'A1', userName: 'Mike', pageId: 'page_1', pageName: 'P1', issue: '' }]
    }) } as unknown as typeof window.fbAdsAutomation;
    render(<ExcelBatchSection disabled={false} onBusyChange={vi.fn()} authorizedUserName="Mike"
      onMatchedAccounts={vi.fn().mockResolvedValue({ accounts: [{ id: 'act_1', name: 'A1' }], rows: [], pagePermissionIssues: [
        { accountId: 'act_1', pageId: 'page_1', message: 'act_1：当前授权主体没有 Page page_1 的 ADVERTISE 任务权限' }
      ] })} />);
    fireEvent.click(screen.getByRole('button', { name: '导入 Excel' }));
    expect(await screen.findByText('当前授权主体没有 Page page_1 的 ADVERTISE 任务权限')).toHaveClass('create-ad-inspection-error');
  });
});
