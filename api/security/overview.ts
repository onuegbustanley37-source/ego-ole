interface ServerlessRequest {
  method?: string;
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
    if (!resp.ok) {
      return { rows: [], ok: false };
    }
    const text = await resp.text();
    const parsed = text ? JSON.parse(text) : [];
    return { rows: Array.isArray(parsed) ? parsed : [], ok: true };
  } catch {
    return { rows: [], ok: false };
  }
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  try {
    const { url, key } = getSupabaseCreds();
    if (!url || !key) {
      res.status(200).json({
        ok: true,
        auditLogs: [],
        bankChangeLogs: [],
        fakePaymentReports: [],
        backups: [],
      });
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
      actorId: String(r.actor_id ?? r.actorId ?? 'system'),
      actorName: String(r.actor_name ?? r.actorName ?? 'Admin'),
      actorRole: String(r.actor_role ?? r.actorRole ?? 'admin'),
      action: String(r.action || 'update'),
      targetType: String(r.target_type ?? r.targetType ?? 'record'),
      targetId: String(r.target_id ?? r.targetId ?? ''),
      summary: String(r.summary || ''),
      createdAtMs: toMs(r.created_at_ms ?? r.createdAtMs ?? r.created_at),
    }));

    const auditFromStore = Array.isArray(storeParsed?.auditLogs)
      ? (storeParsed.auditLogs as Array<Record<string, unknown>>)
      : [];

    const bankFromTable = bankRes.rows.map((r) => {
      const oldB = parseJsonVal(r.old_bank ?? r.oldBank) as Record<string, unknown> | null;
      const newB = (parseJsonVal(r.new_bank ?? r.newBank) as Record<string, unknown> | null) || {};
      return {
        id: String(r.id || ''),
        vendorId: String(r.vendor_id ?? r.vendorId ?? ''),
        vendorName: String(r.vendor_name ?? r.vendorName ?? 'Vendor'),
        stallId: r.stall_id ? String(r.stall_id) : undefined,
        changedById: String(r.changed_by_id ?? r.changedById ?? ''),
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

    const bankFromStore = Array.isArray(storeParsed?.bankChangeLogs)
      ? (storeParsed.bankChangeLogs as Array<Record<string, unknown>>)
      : [];

    const reportsFromTable = reportsRes.rows.map((r) => ({
      id: String(r.id || ''),
      orderId: String(r.order_id ?? r.orderId ?? ''),
      orderCode: String(r.order_code ?? r.orderCode ?? r.order_id ?? ''),
      stallId: String(r.stall_id ?? r.stallId ?? ''),
      stallName: String(r.stall_name ?? r.stallName ?? 'Stall'),
      vendorId: String(r.vendor_id ?? r.vendorId ?? ''),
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

    const reportsFromStore = Array.isArray(storeParsed?.fakePaymentReports)
      ? (storeParsed.fakePaymentReports as Array<Record<string, unknown>>)
      : [];

    const backupsList = Array.isArray(backupsParsed)
      ? backupsParsed
      : Array.isArray(storeParsed?.backups)
        ? storeParsed.backups
        : [];

    const dedupe = <T extends { id?: unknown; createdAtMs?: number }>(list: T[]): T[] => {
      const seen = new Map<string, T>();
      for (const item of list) {
        const id = String(item?.id || '').trim();
        if (id && !seen.has(id)) seen.set(id, item);
      }
      return Array.from(seen.values()).sort(
        (a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0)
      );
    };

    res.status(200).json({
      ok: true,
      auditLogs: dedupe([...auditFromTable, ...auditFromStore] as Array<{ id: string; createdAtMs: number }>),
      bankChangeLogs: dedupe([...bankFromTable, ...bankFromStore] as Array<{ id: string; createdAtMs: number }>),
      fakePaymentReports: dedupe([...reportsFromTable, ...reportsFromStore] as Array<{ id: string; createdAtMs: number }>),
      backups: backupsList,
    });
  } catch (err) {
    console.error('[GET /api/security/overview Error]', err);
    res.status(500).json({
      ok: false,
      error: 'Could not load logs. Tap Refresh to retry.',
    });
  }
}
