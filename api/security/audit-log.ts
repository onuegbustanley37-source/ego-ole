import crypto from 'node:crypto';

interface ServerlessRequest {
  method?: string;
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

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const actorRole =
      body.actorRole === 'vendor' ? 'vendor' : body.actorRole === 'owner' ? 'owner' : 'admin';

    const entry = {
      id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      actorId: sanitizeText(body.actorId, 100) || 'system',
      actorName: sanitizeText(body.actorName, 120) || 'Admin',
      actorRole,
      action: sanitizeText(body.action, 80) || 'update',
      targetType: sanitizeText(body.targetType, 60) || 'record',
      targetId: sanitizeText(body.targetId, 120) || '',
      summary: sanitizeText(body.summary, 400) || 'Admin action recorded',
      createdAtMs: Date.now(),
    };

    const { url, key } = getSupabaseCreds();
    if (url && key) {
      await fetch(`${url}/rest/v1/admin_audit_logs`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          id: entry.id,
          actor_id: entry.actorId,
          actor_name: entry.actorName,
          actor_role: entry.actorRole,
          action: entry.action,
          target_type: entry.targetType,
          target_id: entry.targetId,
          summary: entry.summary,
          created_at: new Date(entry.createdAtMs).toISOString(),
        }),
      }).catch(() => {});
    }

    res.status(201).json({ ok: true, entry });
  } catch (err) {
    console.error('[POST /api/security/audit-log Error]', err);
    res.status(500).json({ ok: false, error: 'Unable to record audit log.' });
  }
}
