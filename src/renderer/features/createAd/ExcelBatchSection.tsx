import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '../../components/Section.js';
import type { AdAccountOption, CreateAdPagePermissionIssue } from '../../../shared/types.js';
import type { ExcelAccountRow, ExcelImportSession } from '../../../shared/excelBatch.js';

export function ExcelBatchSection({ onBusyChange, disabled, authorizedUserName, onMatchedAccounts, onImportedAccounts, onSessionImported }: {
  onSessionImported?(session: ExcelImportSession): Promise<import('../../../shared/excelBatch.js').ExcelImportQueryResult>;
  onImportedAccounts?(rows: ExcelAccountRow[]): void;
  authorizedUserName: string;
  onMatchedAccounts(rows: ExcelAccountRow[]): Promise<{ accounts: AdAccountOption[]; rows: ExcelAccountRow[]; pagePermissionIssues: CreateAdPagePermissionIssue[] }>;
  onBusyChange(busy: boolean): void;
  disabled: boolean;
}) {
  const { i18n } = useTranslation();
  const en = i18n.resolvedLanguage === 'en-US';
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [session, setSession] = useState<ExcelImportSession | null>(null);
  const [inaccessibleAccountIds, setInaccessibleAccountIds] = useState<string[]>([]);
  const [pagePermissionIssues, setPagePermissionIssues] = useState<CreateAdPagePermissionIssue[]>([]);

  async function importExcel() {
    setBusy(true);
    setFeedback('');
    onBusyChange(true);
    try {
      const imported = await window.fbAdsAutomation.importExcelBatch();
      if (imported) {
        setSession(imported);
        onImportedAccounts?.(imported.rows.filter(row => !row.issue));
        setInaccessibleAccountIds([]);
        setPagePermissionIssues([]);
        if (onSessionImported) {
          const result = await onSessionImported(imported);
          setSession({ ...imported, rows: result.rows });
          setPagePermissionIssues(result.pagePermissionIssues);
          return;
        }
        const users = [...new Set(imported.rows.map(row => row.userName))];
        const matched = authorizedUserName.trim() && users.length > 0 && users.every(name => name.trim() && normalize(name) === normalize(authorizedUserName));
        if (matched) {
          const validation = await onMatchedAccounts(imported.rows.filter(row => !row.issue));
          const resolved = new Map(validation.rows.map(row => [row.rowId, row]));
          setSession({ ...imported, rows: imported.rows.map(row => resolved.get(row.rowId) ?? row) });
          const availableIds = new Set(validation.accounts.map(account => account.id.replace(/^act_/, '')));
          setPagePermissionIssues(validation.pagePermissionIssues);
          setInaccessibleAccountIds(imported.rows
            .filter(row => !row.issue && !availableIds.has(row.accountId.replace(/^act_/, '')))
            .map(row => row.accountId));
        }
      }
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  const normalize = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  const users = [...new Set(session?.rows.map(row => row.userName) ?? [])];
  const excelUserMissing = users.length === 0 || users.some(name => !name.trim());
  const apiUserMissing = !authorizedUserName.trim();
  const mismatch = Boolean(authorizedUserName.trim()) && users.some(name => name.trim() && normalize(name) !== normalize(authorizedUserName));
  const pageIdMissing = Boolean(session?.rows.some(row => !row.pageId));

  return <Section title={en ? 'Excel batch creation' : 'Excel 批量创建'}>
    <button type="button" className="create-ad-query-button" disabled={disabled || busy}
      aria-busy={busy} title={feedback || undefined} onClick={() => void importExcel()}>
      {en ? 'Import Excel' : '导入 Excel'}
    </button>
    {feedback && <p role="alert" className="create-ad-inspection-message">{feedback}</p>}
    {session && <>
      <p className="section-note">{session.fileName} · {session.rows.length} {en ? 'account records' : '个账户记录'}</p>
      <p className="section-note">{en ? 'Excel user' : 'Excel 用户'}：{users.filter(Boolean).join('、') || (en ? 'Not provided' : '未填写')}</p>
      {!onSessionImported && <p className="section-note">{en ? 'API user' : 'API 授权用户'}：{authorizedUserName || (en ? 'Unknown' : '未知')}</p>}
      {busy && <p role="status" className="section-note">{en ? 'Querying accounts and Pages for each Excel user…' : '正在按 Excel 用户分别查询账户和公共主页…'}</p>}
      {!onSessionImported && mismatch && <p role="alert" className="create-ad-inspection-message create-ad-inspection-error">{en ? 'Excel and API user names differ. Check the authorization before proceeding.' : 'Excel 用户名称与当前 API 授权用户名不一致，请核对授权。'}</p>}
      {excelUserMissing && <p role="alert" className="create-ad-inspection-message create-ad-inspection-error">{en ? 'Excel has no user name; creation is blocked.' : 'Excel 没有用户名称，不能开始创建。'}</p>}
      {!onSessionImported && apiUserMissing && <p role="alert" className="create-ad-inspection-message create-ad-inspection-error">{en ? 'The API is not authorized; authorize the matching Facebook user before creation.' : 'API 未授权，请先完成与 Excel 用户匹配的 Facebook 授权。'}</p>}
      {!onSessionImported && !busy && pageIdMissing && <p className="create-ad-inspection-message">{en ? 'Some accounts have no matched Page. Check the details below and select a Page manually.' : '部分账户尚未匹配公共主页，请查看下方具体结果并手动选择。'}</p>}
      {session.issues.map((issue, index) => <p role="alert" className="create-ad-inspection-message" key={index}>{issue}</p>)}
      {users.map(user => {
        const rows = session.rows.filter(row => row.userName === user);
        const messages = new Map<string, string[]>();
        for (const row of rows) {
          const errors = [row.issue,
            ...(inaccessibleAccountIds.includes(row.accountId) ? [en ? 'Account not accessible' : '无权访问广告账户'] : []),
            ...pagePermissionIssues.filter(issue => issue.accountId === row.accountId).map(issue => {
              const prefix = `${row.accountId}：`;
              return issue.message.startsWith(prefix) ? issue.message.slice(prefix.length) : issue.message;
            })].filter(Boolean);
          for (const message of new Set(errors)) messages.set(message, [...(messages.get(message) ?? []), row.accountId.replace(/^act_/, '')]);
        }
        return <div key={user}>
          {onSessionImported && <p className="section-note">{en ? 'Authorization user' : '对应授权用户'}：{user || (en ? 'Unknown user' : '用户未知')}</p>}
          {[...messages].map(([message, ids]) => <p key={message} role="alert" className="create-ad-inspection-message create-ad-inspection-error">
            {message}{ids.length < rows.length ? ` (${ids.join('、')})` : ''}
          </p>)}
          {rows.map(row => <div key={row.rowId} className="section-note">
        <div>{row.accountId.replace(/^act_/, '')} · {row.accountName}</div>
        {(row.pageId || row.pageName) && <div>{en ? 'Page' : '公共主页'}：{row.pageName || row.pageId}{row.pageId ? ` · ${row.pageId}` : ''}</div>}
          </div>)}
        </div>;
      })}
      {onSessionImported ? <p className="section-note">{en ? 'Accounts and Pages are queried separately using each Excel user’s saved authorization. See the results above.' : '账户和公共主页按 Excel 用户分别使用已保存的授权查询，具体结果见上方。仅自动勾选状态、备注均为空且查询无错误的账户。'}</p> : !busy && !feedback && !mismatch && !excelUserMissing && !apiUserMissing && inaccessibleAccountIds.length === 0 && pagePermissionIssues.length === 0 && <p className="section-note">{en ? 'Accounts and Page permissions queried. Only rows with empty Status and Remarks are automatically selected.' : '广告账户和公共主页权限已查询；仅自动选中“状态”和“备注”均为空的账户。'}</p>}
    </>}
  </Section>;
}
