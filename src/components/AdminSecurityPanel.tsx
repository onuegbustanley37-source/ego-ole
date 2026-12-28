import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Database,
  History,
  Landmark,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  type SecurityAuditLog,
  type SecurityBackupMeta,
  type SecurityBankChangeLog,
  type SecurityFakePaymentReport,
  fetchSecurityOverviewData,
  resolveFakePaymentReportAction,
  runSecurityBackupAction,
} from '../lib/security';
import { formatReceiptDateTime } from '../lib/receipt';
import { Button } from './ui/button';
import { Card } from './ui/card';

type SecurityFilterMode = 'active' | 'resolved' | 'archived' | 'all';

export const AdminSecurityPanel: React.FC<{ adminName?: string }> = ({ adminName = 'Admin' }) => {
  const { adminArchivedRegistry, setRecordsArchived } = useMarket();
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLog[]>([]);
  const [bankLogs, setBankLogs] = useState<SecurityBankChangeLog[]>([]);
  const [fakeReports, setFakeReports] = useState<SecurityFakePaymentReport[]>([]);
  const [backups, setBackups] = useState<SecurityBackupMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [archivingKey, setArchivingKey] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<SecurityFilterMode>('active');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const securityArchivedMap = adminArchivedRegistry.security || {};

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSecurityOverviewData();
      setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
      setBankLogs(Array.isArray(data.bankChangeLogs) ? data.bankChangeLogs : []);
      setFakeReports(Array.isArray(data.fakePaymentReports) ? data.fakePaymentReports : []);
      setBackups(Array.isArray(data.backups) ? data.backups : []);
    } catch {
      setError('Could not load logs. Tap Refresh to retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleRunBackup = async () => {
    setBackupBusy(true);
    setError(null);
    setNotice(null);
    try {
      const backup = await runSecurityBackupAction('manual');
      setNotice(`Backup created: ${backup.filename || 'snapshot saved'}`);
      await loadOverview();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(
        msg && !/unexpected token|not valid json/i.test(msg)
          ? msg
          : 'Could not create backup. Tap Run Backup Now to retry.'
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const handleResolveReport = async (reportId: string) => {
    setResolvingId(reportId);
    setError(null);
    setNotice(null);
    try {
      await resolveFakePaymentReportAction(reportId, adminName);
      setNotice('Fake payment report marked as resolved.');
      await loadOverview();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(
        msg && !/unexpected token|not valid json/i.test(msg)
          ? msg
          : 'Could not resolve report. Please tap Refresh and try again.'
      );
    } finally {
      setResolvingId(null);
    }
  };

  const handleArchiveToggle = async (ids: string[], archived: boolean, label: string) => {
    if (ids.length === 0) return;
    setArchivingKey(ids[0]);
    setError(null);
    try {
      await setRecordsArchived('security', ids, archived);
      setNotice(
        archived
          ? `Archived ${label} (view filtered cleanly; audit trail preserved forever).`
          : `Restored ${label} to Active security view.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update archive state.');
    } finally {
      setArchivingKey(null);
    }
  };

  const filteredReports = useMemo(() => {
    return fakeReports.filter((r) => {
      const isArch = Boolean(securityArchivedMap[r.id]);
      if (filterMode === 'archived') return isArch;
      if (filterMode === 'resolved') return !isArch && r.status === 'resolved';
      if (filterMode === 'active') return !isArch;
      return true;
    });
  }, [fakeReports, securityArchivedMap, filterMode]);

  const filteredBankLogs = useMemo(() => {
    return bankLogs.filter((b) => {
      const isArch = Boolean(securityArchivedMap[`bank_${b.id}`]);
      if (filterMode === 'archived') return isArch;
      if (filterMode === 'active') return !isArch;
      return true;
    });
  }, [bankLogs, securityArchivedMap, filterMode]);

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((l) => {
      const isArch = Boolean(securityArchivedMap[`audit_${l.id}`]);
      if (filterMode === 'archived') return isArch;
      if (filterMode === 'active') return !isArch;
      return true;
    });
  }, [auditLogs, securityArchivedMap, filterMode]);

  const archivedCount = useMemo(() => {
    let count = 0;
    for (const r of fakeReports) if (securityArchivedMap[r.id]) count++;
    for (const b of bankLogs) if (securityArchivedMap[`bank_${b.id}`]) count++;
    for (const l of auditLogs) if (securityArchivedMap[`audit_${l.id}`]) count++;
    return count;
  }, [fakeReports, bankLogs, auditLogs, securityArchivedMap]);

  const resolvedUnarchivedReportIds = useMemo(
    () =>
      fakeReports
        .filter((r) => r.status === 'resolved' && !securityArchivedMap[r.id])
        .map((r) => r.id),
    [fakeReports, securityArchivedMap]
  );

  const openReportCount = fakeReports.filter((r) => r.status === 'open').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#D4AF37]" />
            Security Center &amp; Audit Logs
          </h2>
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
            Bank change history, fake payment alerts, admin action logs, and daily backups. Records can be archived for clean triage and are never deleted.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadOverview()}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleRunBackup()}
            disabled={backupBusy}
            className="bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#1F1F1F]"
          >
            <Database className="h-3.5 w-3.5" />
            {backupBusy ? 'Backing up...' : 'Run Backup Now'}
          </Button>
        </div>
      </div>

      {/* Non-Destructive Archive Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-[#FAFAFA] dark:bg-[#121212] p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'active', label: 'Active View' },
              { id: 'resolved', label: 'Resolved Reports' },
              { id: 'archived', label: `Archived (${archivedCount})` },
              { id: 'all', label: 'All Logs' },
            ] as Array<{ id: SecurityFilterMode; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`h-8 px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors border ${
                filterMode === tab.id
                  ? 'bg-[#0A0A0A] text-[#D4AF37] border-[#D4AF37]'
                  : 'bg-[#FFFFFF] dark:bg-[#1A1A1A] text-[#555555] dark:text-[#CCCCCC] border-[#E5E5E5] dark:border-[#333333]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filterMode !== 'archived' && resolvedUnarchivedReportIds.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={Boolean(archivingKey)}
            onClick={() =>
              void handleArchiveToggle(
                resolvedUnarchivedReportIds,
                true,
                `${resolvedUnarchivedReportIds.length} resolved alert(s)`
              )
            }
            className="h-8 text-xs font-bold"
          >
            <Archive className="h-3.5 w-3.5" />
            Archive resolved alerts ({resolvedUnarchivedReportIds.length})
          </Button>
        )}
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-900">
          {error}
        </div>
      )}

      {/* Fake Payment Reports */}
      <Card className="p-4 sm:p-5 space-y-3 border border-red-200 dark:border-red-900/50">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            Fake Payment Reports ({openReportCount} open · {filteredReports.length} shown)
          </h3>
        </div>
        {filteredReports.length === 0 ? (
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
            No fake payment reports match this view.
          </p>
        ) : (
          <div className="space-y-2">
            {filteredReports.map((r) => {
              const isArch = Boolean(securityArchivedMap[r.id]);
              return (
                <div
                  key={r.id}
                  className={`rounded-lg border p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    r.status === 'open'
                      ? 'border-red-300 bg-red-50/70 dark:bg-red-950/20'
                      : 'border-[#E5E5E5] bg-[#FAFAFA] dark:bg-[#141414]'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex flex-wrap items-center gap-1.5">
                      <span>
                        {r.orderCode} · ₦{Math.round(r.amount).toLocaleString('en-NG')} · {r.stallName}
                      </span>
                      {isArch && (
                        <span className="rounded bg-[#555555] px-1.5 py-0.5 text-[9px] font-black uppercase text-[#FFFFFF]">
                          ARCHIVED
                        </span>
                      )}
                    </div>
                    <div className="text-[#444444] dark:text-[#CCCCCC]">
                      Buyer: {r.buyerName} {r.buyerPhone ? `(${r.buyerPhone})` : ''} — {r.reason}
                    </div>
                    <div className="text-[11px] text-[#666666] dark:text-[#999999]">
                      {formatReceiptDateTime(r.createdAtMs)}
                      {r.status === 'resolved' && r.resolvedBy ? ` · Resolved by ${r.resolvedBy}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {r.status === 'open' ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={resolvingId === r.id}
                        onClick={() => void handleResolveReport(r.id)}
                        className="bg-emerald-700 hover:bg-emerald-800 text-white shrink-0 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {resolvingId === r.id ? 'Saving...' : 'Mark Resolved'}
                      </Button>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-700 shrink-0">Resolved</span>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={archivingKey === r.id}
                      onClick={() =>
                        void handleArchiveToggle([r.id], !isArch, `report ${r.orderCode}`)
                      }
                      className="h-8 text-xs font-bold"
                    >
                      {isArch ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Unarchive
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Bank Change History */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
            <Landmark className="h-4 w-4 text-[#D4AF37]" />
            Vendor Bank Change History ({filteredBankLogs.length} shown of {bankLogs.length})
          </h3>
        </div>
        {filteredBankLogs.length === 0 ? (
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
            No bank changes match this view.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E5E5] dark:border-[#2A2A2A] text-[#666666]">
                  <th className="py-2 pr-3 font-bold">Vendor</th>
                  <th className="py-2 pr-3 font-bold">Old Bank</th>
                  <th className="py-2 pr-3 font-bold">New Bank</th>
                  <th className="py-2 pr-3 font-bold">Changed By</th>
                  <th className="py-2 pr-3 font-bold">Time</th>
                  <th className="py-2 font-bold text-right">Archive</th>
                </tr>
              </thead>
              <tbody>
                {filteredBankLogs.map((entry) => {
                  const key = `bank_${entry.id}`;
                  const isArch = Boolean(securityArchivedMap[key]);
                  return (
                    <tr key={entry.id} className="border-b border-[#F0F0F0] dark:border-[#1E1E1E]">
                      <td className="py-2 pr-3 font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {entry.vendorName}
                      </td>
                      <td className="py-2 pr-3 text-[#666666] dark:text-[#AAAAAA]">
                        {entry.oldBank
                          ? `${entry.oldBank.bankName || '-'} · ${entry.oldBank.accountNumber || '-'}`
                          : 'None'}
                      </td>
                      <td className="py-2 pr-3 font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {entry.newBank.bankName} · {entry.newBank.accountNumber}
                      </td>
                      <td className="py-2 pr-3">
                        {entry.changedByName} ({entry.changedByRole})
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap text-[#666666]">
                        {formatReceiptDateTime(entry.createdAtMs)}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void handleArchiveToggle([key], !isArch, 'bank change log')
                          }
                          className="text-[11px] font-bold text-[#8A6213] dark:text-[#D4AF37] hover:underline cursor-pointer"
                        >
                          {isArch ? 'Unarchive' : 'Archive'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Admin Action Audit Logs */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
            <History className="h-4 w-4 text-[#D4AF37]" />
            Admin Action Audit Log ({filteredAuditLogs.length} shown of {auditLogs.length})
          </h3>
          {filterMode === 'active' && filteredAuditLogs.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                void handleArchiveToggle(
                  filteredAuditLogs.map((l) => `audit_${l.id}`),
                  true,
                  `${filteredAuditLogs.length} audit log(s)`
                )
              }
              className="h-7 text-[11px] font-bold"
            >
              <Archive className="h-3 w-3" />
              Archive shown logs ({filteredAuditLogs.length})
            </Button>
          )}
        </div>
        {filteredAuditLogs.length === 0 ? (
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">No admin changes match this view.</p>
        ) : (
          <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
            {filteredAuditLogs.map((log) => {
              const key = `audit_${log.id}`;
              const isArch = Boolean(securityArchivedMap[key]);
              return (
                <div
                  key={log.id}
                  className="rounded-md border border-[#EEEEEE] dark:border-[#242424] px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                >
                  <div className="min-w-0">
                    <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">{log.actorName}</span>{' '}
                    <span className="text-[#666666]">({log.actorRole})</span>: {log.summary}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-[#777777] whitespace-nowrap">
                      {formatReceiptDateTime(log.createdAtMs)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleArchiveToggle([key], !isArch, 'audit entry')}
                      className="text-[11px] font-bold text-[#8A6213] dark:text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      {isArch ? 'Unarchive' : 'Archive'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Daily Backups */}
      <Card className="p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
          <Database className="h-4 w-4 text-[#D4AF37]" />
          Automated Daily Backups ({backups.length})
        </h3>
        <p className="text-[11px] text-[#666666] dark:text-[#AAAAAA]">
          Database row-level security SQL is ready at <span className="font-mono font-semibold">migrations/security_rls_hardening.sql</span> for Supabase SQL Editor.
        </p>
        {backups.length === 0 ? (
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">No backups recorded yet.</p>
        ) : (
          <div className="space-y-1.5">
            {backups.slice(0, 10).map((b) => (
              <div
                key={b.id}
                className="rounded-md border border-[#EEEEEE] dark:border-[#242424] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-mono font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">{b.filename}</span>{' '}
                  <span className="text-[#666666]">({b.trigger}, {(b.sizeBytes / 1024).toFixed(1)} KB)</span>
                </div>
                <span className="text-[11px] text-[#777777]">
                  {formatReceiptDateTime(b.createdAtMs)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
