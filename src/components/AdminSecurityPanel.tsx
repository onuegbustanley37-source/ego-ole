import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  History,
  Landmark,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';

interface SecurityAuditLog {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAtMs: number;
}

interface SecurityBankChangeLog {
  id: string;
  vendorId: string;
  vendorName: string;
  changedByName: string;
  changedByRole: string;
  oldBank?: { bankName?: string; accountNumber?: string; accountName?: string } | null;
  newBank: { bankName: string; accountNumber: string; accountName: string };
  createdAtMs: number;
}

interface SecurityFakePaymentReport {
  id: string;
  orderId: string;
  orderCode: string;
  stallName: string;
  vendorName: string;
  buyerName: string;
  buyerPhone: string;
  amount: number;
  reason: string;
  status: 'open' | 'resolved';
  resolvedBy?: string;
  resolvedAtMs?: number;
  createdAtMs: number;
}

interface SecurityBackupMeta {
  id: string;
  filename: string;
  dateKey: string;
  sizeBytes: number;
  filesIncluded: string[];
  trigger: 'auto-daily' | 'manual';
  createdAtMs: number;
}

export const AdminSecurityPanel: React.FC<{ adminName?: string }> = ({ adminName = 'Admin' }) => {
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLog[]>([]);
  const [bankLogs, setBankLogs] = useState<SecurityBankChangeLog[]>([]);
  const [fakeReports, setFakeReports] = useState<SecurityFakePaymentReport[]>([]);
  const [backups, setBackups] = useState<SecurityBackupMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/security/overview', { cache: 'no-store' });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Unable to load security logs.');
      }
      setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
      setBankLogs(Array.isArray(data.bankChangeLogs) ? data.bankChangeLogs : []);
      setFakeReports(Array.isArray(data.fakePaymentReports) ? data.fakePaymentReports : []);
      setBackups(Array.isArray(data.backups) ? data.backups : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security overview.');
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
      const resp = await fetch('/api/security/backup', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Backup failed.');
      }
      setNotice(`Backup created: ${data.backup?.filename || 'snapshot saved'}`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleResolveReport = async (reportId: string) => {
    setResolvingId(reportId);
    setError(null);
    setNotice(null);
    try {
      const resp = await fetch(`/api/security/fake-payment-report/${encodeURIComponent(reportId)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolvedBy: adminName }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Could not resolve report.');
      }
      setNotice('Fake payment report marked as resolved.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve report.');
    } finally {
      setResolvingId(null);
    }
  };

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
            Bank change history, fake payment alerts, admin action logs, and daily backups.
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
            Fake Payment Reports ({openReportCount} open)
          </h3>
        </div>
        {fakeReports.length === 0 ? (
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">No fake payment reports submitted yet.</p>
        ) : (
          <div className="space-y-2">
            {fakeReports.map((r) => (
              <div
                key={r.id}
                className={`rounded-lg border p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  r.status === 'open'
                    ? 'border-red-300 bg-red-50/70 dark:bg-red-950/20'
                    : 'border-[#E5E5E5] bg-[#FAFAFA] dark:bg-[#141414]'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {r.orderCode} · ₦{Math.round(r.amount).toLocaleString('en-NG')} · {r.stallName}
                  </div>
                  <div className="text-[#444444] dark:text-[#CCCCCC]">
                    Buyer: {r.buyerName} {r.buyerPhone ? `(${r.buyerPhone})` : ''} — {r.reason}
                  </div>
                  <div className="text-[11px] text-[#666666] dark:text-[#999999]">
                    {new Date(r.createdAtMs).toLocaleString('en-NG')}
                    {r.status === 'resolved' && r.resolvedBy ? ` · Resolved by ${r.resolvedBy}` : ''}
                  </div>
                </div>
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
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Bank Change History */}
      <Card className="p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
          <Landmark className="h-4 w-4 text-[#D4AF37]" />
          Vendor Bank Change History ({bankLogs.length})
        </h3>
        {bankLogs.length === 0 ? (
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">No bank changes recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E5E5] dark:border-[#2A2A2A] text-[#666666]">
                  <th className="py-2 pr-3 font-bold">Vendor</th>
                  <th className="py-2 pr-3 font-bold">Old Bank</th>
                  <th className="py-2 pr-3 font-bold">New Bank</th>
                  <th className="py-2 pr-3 font-bold">Changed By</th>
                  <th className="py-2 font-bold">Time</th>
                </tr>
              </thead>
              <tbody>
                {bankLogs.map((entry) => (
                  <tr key={entry.id} className="border-b border-[#F0F0F0] dark:border-[#1E1E1E]">
                    <td className="py-2 pr-3 font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">{entry.vendorName}</td>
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
                    <td className="py-2 whitespace-nowrap text-[#666666]">
                      {new Date(entry.createdAtMs).toLocaleString('en-NG')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Admin Action Audit Logs */}
      <Card className="p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
          <History className="h-4 w-4 text-[#D4AF37]" />
          Admin Action Audit Log ({auditLogs.length})
        </h3>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">No admin changes logged yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-md border border-[#EEEEEE] dark:border-[#242424] px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div className="min-w-0">
                  <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">{log.actorName}</span>{' '}
                  <span className="text-[#666666]">({log.actorRole})</span>: {log.summary}
                </div>
                <span className="text-[11px] text-[#777777] whitespace-nowrap">
                  {new Date(log.createdAtMs).toLocaleString('en-NG')}
                </span>
              </div>
            ))}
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
                  {new Date(b.createdAtMs).toLocaleString('en-NG')}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
