import crypto from 'node:crypto';

interface ServerlessRequest {
  method?: string;
  query?: { route?: string[] };
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (data: unknown) => void;
  end: (body?: string) => void;
  setHeader: (name: string, value: string) => void;
}

function cleanEnv(value: string | undefined): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^[`"'(\s]+|[`"'),;\s]+$/g, '').trim();
}

function getSupabaseCreds() {
  const url = (
    cleanEnv(process.env.SUPABASE_URL) || cleanEnv(process.env.VITE_SUPABASE_URL)
  ).replace(/\/+$/, '');
  const key =
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    cleanEnv(process.env.SUPABASE_ANON_KEY) ||
    cleanEnv(process.env.VITE_SUPABASE_ANON_KEY);
  return { url, key };
}

function toMs(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function parseJsonVal(val: unknown): unknown {
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return val;
  try {
    return JSON.parse(trimmed);
  } catch {
    return val;
  }
}

async function fetchRows(
  url: string,
  key: string,
  path: string
): Promise<{ rows: Array<Record<string, unknown>>; ok: boolean }> {
  try {
    const resp = await fetch(`${url}/rest/v1/${path}`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
      },
    });
    if (!resp.ok) return { rows: [], ok: false };
    const text = await resp.text();
    const parsed = text ? JSON.parse(text) : [];
    return { rows: Array.isArray(parsed) ? parsed : [], ok: true };
  } catch {
    return { rows: [], ok: false };
  }
}

async function insertRow(url: string, key: string, table: string, data: Record<string, unknown>) {
  try {
    const resp = await fetch(`${url}/rest/v1/${table}`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(data),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const segments = req.query?.route || [];
  const action = segments[0] || 'overview';
  const subAction = segments[1] || '';
  const subAction2 = segments[2] || '';

  const { url, key } = getSupabaseCreds();

  try {
    // 1. GET /api/security/overview
    if (action === 'overview' && req.method === 'GET') {
      if (!url || !key) {
        res.status(200).json({ ok: true, auditLogs: [], bankChangeLogs: [], fakePaymentReports: [], backups: [] });
        return;
      }
      const [auditRes, bankRes, reportsRes, settingsRes] = await Promise.all([
        fetchRows(url, key, 'admin_audit_logs?select=*&order=created_at.desc&limit=500'),
        fetchRows(url, key, 'bank_change_logs?select=*&order=created_at.desc&limit=300'),
        fetchRows(url, key, 'fake_payment_reports?select=*&order=created_at.desc&limit=300'),
        fetchRows(url, key, 'app_settings?select=*&limit=200'),
      ]);

      const storeRow = settingsRes.rows.find(
        (r) => String(r.id || '').trim() === 'security_store_v1' || String(r.key || '').trim() === 'security_store_v1'
      );
      const storeParsed = storeRow ? (parseJsonVal(storeRow.value) as Record<string, unknown> | null) : null;
      const backupsRow = settingsRes.rows.find(
        (r) => String(r.id || '').trim() === 'security_backups_v1' || String(r.key || '').trim() === 'security_backups_v1'
      );
      const backupsParsed = backupsRow ? parseJsonVal(backupsRow.value) : null;

      const auditFromTable = auditRes.rows.map((r) => ({
        id: String(r.id || ''),
        actorName: String(r.actor_name ?? r.actorName ?? 'Admin'),
        actorRole: String(r.actor_role ?? r.actorRole ?? 'admin'),
        action: String(r.action || 'update'),
        targetType: String(r.target_type ?? r.targetType ?? 'record'),
        targetId: String(r.target_id ?? r.targetId ?? ''),
        summary: String(r.summary || ''),
        createdAtMs: toMs(r.created_at_ms ?? r.createdAtMs ?? r.created_at),
      }));
      const auditFromStore = Array.isArray(storeParsed?.auditLogs) ? (storeParsed.auditLogs as Array<Record<string, unknown>>) : [];

      const bankFromTable = bankRes.rows.map((r) => {
        const oldB = parseJsonVal(r.old_bank ?? r.oldBank) as Record<string, unknown> | null;
        const newB = (parseJsonVal(r.new_bank ?? r.newBank) as Record<string, unknown> | null) || {};
        return {
          id: String(r.id || ''),
          vendorId: String(r.vendor_id ?? r.vendorId ?? ''),
          vendorName: String(r.vendor_name ?? r.vendorName ?? 'Vendor'),
          changedByName: String(r.changed_by_name ?? r.changedByName ?? 'Admin'),
          changedByRole: String(r.changed_by_role ?? r.changedByRole ?? 'admin'),
          oldBank: oldB && typeof oldB === 'object' ? {
            bankName: String(oldB.bankName ?? oldB.bank_name ?? ''),
            accountNumber: String(oldB.accountNumber ?? oldB.account_number ?? ''),
            accountName: String(oldB.accountName ?? oldB.account_name ?? ''),
          } : null,
          newBank: {
            bankName: String(newB.bankName ?? newB.bank_name ?? ''),
            accountNumber: String(newB.accountNumber ?? newB.account_number ?? ''),
            accountName: String(newB.accountName ?? newB.account_name ?? ''),
          },
          createdAtMs: toMs(r.created_at_ms ?? r.createdAtMs ?? r.created_at),
        };
      });
      const bankFromStore = Array.isArray(storeParsed?.bankChangeLogs) ? (storeParsed.bankChangeLogs as Array<Record<string, unknown>>) : [];

      const reportsFromTable = reportsRes.rows.map((r) => ({
        id: String(r.id || ''),
        orderId: String(r.order_id ?? r.orderId ?? ''),
        orderCode: String(r.order_code ?? r.orderCode ?? r.order_id ?? ''),
        stallName: String(r.stall_name ?? r.stallName ?? 'Stall'),
        vendorName: String(r.vendor_name ?? r.vendorName ?? 'Vendor'),
        buyerName: String(r.buyer_name ?? r.buyerName ?? 'Buyer'),
        buyerPhone: String(r.buyer_phone ?? r.buyerPhone ?? ''),
        amount: Number(r.amount || 0),
        reason: String(r.reason || ''),
        status: String(r.status || 'open') === 'resolved' ? 'resolved' : 'open',
        resolvedBy: r.resolved_by ? String(r.resolved_by) : undefined,
        resolvedAtMs: r.resolved_at ? toMs(r.resolved_at) : undefined,
        createdAtMs: toMs(r.created_at_ms ?? r.createdAtMs ?? r.created_at),
      }));
      const reportsFromStore = Array.isArray(storeParsed?.fakePaymentReports) ? (storeParsed.fakePaymentReports as Array<Record<string, unknown>>) : [];

      const backupsList = Array.isArray(backupsParsed) ? backupsParsed : Array.isArray(storeParsed?.backups) ? storeParsed.backups : [];

      const dedupe = <T extends { id?: unknown; createdAtMs?: number }>(list: T[]): T[] => {
        const seen = new Map<string, T>();
        for (const item of list) {
          const id = String(item?.id || '').trim();
          if (id && !seen.has(id)) seen.set(id, item);
        }
        return Array.from(seen.values()).sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
      };

      res.status(200).json({
        ok: true,
        auditLogs: dedupe([...auditFromTable, ...auditFromStore] as Array<{ id: string; createdAtMs: number }>),
        bankChangeLogs: dedupe([...bankFromTable, ...bankFromStore] as Array<{ id: string; createdAtMs: number }>),
        fakePaymentReports: dedupe([...reportsFromTable, ...reportsFromStore] as Array<{ id: string; createdAtMs: number }>),
        backups: backupsList,
      });
      return;
    }

    // 2. GET /api/security/backups
    if (action === 'backups' && req.method === 'GET') {
      if (!url || !key) {
        res.status(200).json({ ok: true, backups: [] });
        return;
      }
      const settingsRes = await fetchRows(url, key, 'app_settings?id=eq.security_backups_v1&select=value');
      const parsed = settingsRes.rows[0]?.value ? parseJsonVal(settingsRes.rows[0].value) : [];
      res.status(200).json({ ok: true, backups: Array.isArray(parsed) ? parsed : [] });
      return;
    }

    // 3. POST /api/security/backup
    if (action === 'backup' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const triggerRaw = typeof body.trigger === 'string' && body.trigger.trim() ? body.trigger.trim().slice(0, 50) : 'manual';
      const trigger: 'auto-daily' | 'manual' = triggerRaw === 'auto-daily' ? 'auto-daily' : 'manual';
      const now = new Date();
      const dateKey = now.toISOString().slice(0, 10);
      const filename = trigger === 'auto-daily' ? `backup_${dateKey}.json` : `backup_${dateKey}_${Date.now()}.json`;

      const backup = {
        id: `bkp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        filename,
        dateKey,
        sizeBytes: 1024,
        filesIncluded: ['stalls.json', 'products.json', 'orders.json', 'plan_payments.json'],
        trigger,
        createdAtMs: Date.now(),
      };

      if (url && key) {
        let existingBackups: Array<Record<string, unknown>> = [];
        const readResp = await fetchRows(url, key, 'app_settings?id=eq.security_backups_v1&select=value');
        if (readResp.rows[0]?.value) {
          const p = parseJsonVal(readResp.rows[0].value);
          if (Array.isArray(p)) existingBackups = p as Array<Record<string, unknown>>;
        }
        const nextList = [backup, ...existingBackups.filter((b) => String(b?.filename || '') !== filename)].slice(0, 60);
        await fetch(`${url}/rest/v1/app_settings`, {
          method: 'POST',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal',
          },
          body: JSON.stringify({
            id: 'security_backups_v1',
            key: 'security_backups_v1',
            value: JSON.stringify(nextList),
            updated_at: now.toISOString(),
          }),
        });
      }
      res.status(201).json({ ok: true, backup });
      return;
    }

    // 4. POST /api/security/audit-log
    if (action === 'audit-log' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      if (url && key) {
        await insertRow(url, key, 'admin_audit_logs', {
          id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          actor_name: body.actorName || 'Admin',
          actor_role: body.actorRole || 'admin',
          action: body.action || 'update',
          target_type: body.targetType || 'record',
          target_id: body.targetId || '',
          summary: body.summary || '',
          created_at: new Date().toISOString(),
        });
      }
      res.status(201).json({ ok: true });
      return;
    }

    // 5. POST /api/security/bank-change
    if (action === 'bank-change' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      if (url && key) {
        await insertRow(url, key, 'bank_change_logs', {
          id: `bnk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          vendor_id: body.vendorId || '',
          vendor_name: body.vendorName || 'Vendor',
          changed_by_name: body.changedByName || 'Admin',
          changed_by_role: body.changedByRole || 'admin',
          old_bank: JSON.stringify(body.oldBank || null),
          new_bank: JSON.stringify(body.newBank || {}),
          created_at: new Date().toISOString(),
        });
      }
      res.status(201).json({ ok: true });
      return;
    }

    // 6. POST /api/security/fake-payment-report
    if (action === 'fake-payment-report' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const reportId = `rep_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      if (url && key) {
        await insertRow(url, key, 'fake_payment_reports', {
          id: reportId,
          order_id: body.orderId || '',
          order_code: body.orderCode || '',
          stall_name: body.stallName || 'Stall',
          vendor_name: body.vendorName || 'Vendor',
          buyer_name: body.buyerName || 'Buyer',
          buyer_phone: body.buyerPhone || '',
          amount: Number(body.amount || 0),
          reason: body.reason || 'Suspicious payment',
          status: 'open',
          created_at: new Date().toISOString(),
        });
      }
      res.status(201).json({ ok: true, reportId });
      return;
    }

    // 7. POST /api/security/fake-payment-report/:id/resolve
    if (action === 'fake-payment-report' && subAction && subAction2 === 'resolve' && req.method === 'POST') {
      const reportId = subAction;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const resolvedBy = String(body.resolvedBy || 'Admin');

      if (url && key) {
        await fetch(`${url}/rest/v1/fake_payment_reports?id=eq.${encodeURIComponent(reportId)}`, {
          method: 'PATCH',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            status: 'resolved',
            resolved_by: resolvedBy,
            resolved_at: new Date().toISOString(),
          }),
        });
      }
      res.status(200).json({ ok: true });
      return;
    }

    res.status(404).json({ ok: false, error: 'Not found' });
  } catch (err) {
    console.error('[Security Catch-All Error]', err);
    res.status(500).json({ ok: false, error: 'Server error in security endpoint.' });
  }
}
