import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { requestSecurityOtpCode, verifySecurityOtpCode } from '../lib/security';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface SecurityOtpPromptProps {
  identifier: string;
  role: 'admin' | 'vendor';
  channel?: 'phone' | 'whatsapp' | 'email';
}

export const SecurityOtpPrompt: React.FC<SecurityOtpPromptProps> = ({
  identifier,
  role,
  channel = 'whatsapp',
}) => {
  const [requested, setRequested] = useState(false);
  const [verified, setVerified] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleRequest = async () => {
    setErr(null);
    setMsg(null);
    const target = identifier.trim();
    if (!target) {
      setErr(role === 'admin' ? 'Enter your Admin email or phone first.' : 'Enter your phone number first.');
      return;
    }
    setBusy(true);
    try {
      const res = await requestSecurityOtpCode({ identifier: target, channel, role });
      setRequested(true);
      setVerified(false);
      setMsg(res.message);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to send security code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async () => {
    setErr(null);
    setMsg(null);
    if (code.replace(/\D/g, '').length !== 6) {
      setErr('Enter the 6-digit security code.');
      return;
    }
    setBusy(true);
    try {
      const res = await verifySecurityOtpCode({ identifier: identifier.trim(), code: code.trim() });
      setVerified(true);
      setMsg(res.message);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Invalid or expired code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#D4AF37]/60 bg-[#FFFBEB]/70 dark:bg-[#1A160B] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold text-[#78350F] dark:text-[#FDE68A] inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
          2-Step Security Code (OTP)
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void handleRequest()}
          className="h-7 px-2.5 text-[11px] font-bold border-[#D4AF37] text-[#0A0A0A] dark:text-[#FDE68A]"
        >
          {requested ? 'Resend Code' : 'Send Code'}
        </Button>
      </div>

      {requested && !verified && (
        <div className="flex gap-2">
          <Input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="6-digit OTP code"
            className="h-9 text-xs font-mono tracking-widest bg-[#FFFFFF] text-[#0A0A0A]"
          />
          <Button
            type="button"
            size="sm"
            disabled={busy || code.length !== 6}
            onClick={() => void handleVerify()}
            className="h-9 px-3 bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#1F1F1F] text-xs font-bold shrink-0"
          >
            Verify
          </Button>
        </div>
      )}

      {verified && (
        <p className="text-[11px] font-extrabold text-emerald-700">Security code verified.</p>
      )}
      {msg && !verified && (
        <p className="text-[11px] font-semibold text-[#555555] dark:text-[#CCCCCC]">{msg}</p>
      )}
      {err && <p className="text-[11px] font-bold text-red-700">{err}</p>}
    </div>
  );
};
