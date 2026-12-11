import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Phone, PhoneCall, ShieldCheck, UserCheck } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  ADMIN_SUPPORT_PHONE_DISPLAY,
  ADMIN_SUPPORT_TEL,
  cleanDigits,
  isValidNigerianPhone,
  isValidPin,
} from '../lib/phoneAuth';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface PhoneNamePinResetFormProps {
  initialPhone?: string;
  requireAdmin?: boolean;
  onCancel: () => void;
  onSuccess: (phone: string) => void;
}

export const PhoneNamePinResetForm: React.FC<PhoneNamePinResetFormProps> = ({
  initialPhone = '',
  requireAdmin = false,
  onCancel,
  onSuccess,
}) => {
  const { resetPinWithNameCode } = useMarket();

  const [phone, setPhone] = useState(() => cleanDigits(initialPhone).slice(0, 11));
  const [nameCode, setNameCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanPhone = cleanDigits(phone);
    const cleanCode = nameCode.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4);

    if (!isValidNigerianPhone(cleanPhone)) {
      setErrorMsg('Phone number must be 11 digits starting with 0 (e.g. 08012345678).');
      return;
    }
    if (cleanCode.length < 2) {
      setErrorMsg('Enter the first 4 letters of your registered Brand Name.');
      return;
    }
    if (!isValidPin(newPin)) {
      setErrorMsg('New PIN must be 4 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      setErrorMsg('PINs do not match. Enter the same 4-digit PIN.');
      return;
    }

    setBusy(true);
    try {
      await resetPinWithNameCode({
        phone: cleanPhone,
        nameCode: cleanCode,
        newPin,
        confirmPin,
        requireAdmin,
      });
      onSuccess(cleanPhone);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset PIN right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#333333] hover:text-[#0A0A0A] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Login
        </button>
        <span className="text-[11px] font-mono font-bold text-[#D4AF37] uppercase">
          Self PIN Reset
        </span>
      </div>

      <div className="rounded-xl border border-[#D4AF37]/50 bg-[#F5F5F5] p-3">
        <h3 className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
          <KeyRound className="h-4 w-4 text-[#D4AF37]" />
          Reset PIN with Phone + Name Code
        </h3>
        <p className="text-xs text-[#333333] mt-0.5">
          Enter your 11-digit phone number and the first 4 letters of your registered {requireAdmin ? 'Admin' : 'Brand'} Name.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="space-y-1.5">
          <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5 text-[#D4AF37]" />
            Phone Number
          </label>
          <Input
            required
            type="tel"
            inputMode="numeric"
            maxLength={11}
            value={phone}
            onChange={(e) => setPhone(cleanDigits(e.target.value).slice(0, 11))}
            placeholder="08012345678"
            className="h-11 text-base font-mono bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
            <UserCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
            Name Code (First 4 letters of Brand Name)
          </label>
          <Input
            required
            maxLength={4}
            value={nameCode}
            onChange={(e) =>
              setNameCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4))
            }
            placeholder="e.g. JOSS for Jossy Cakes"
            className="h-11 text-base font-mono uppercase tracking-widest bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
              New 4-digit PIN
            </label>
            <Input
              required
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) => setNewPin(cleanDigits(e.target.value).slice(0, 4))}
              placeholder="••••"
              className="h-11 text-lg font-mono tracking-[0.4em] bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-[#0A0A0A] block">
              Confirm PIN
            </label>
            <Input
              required
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={confirmPin}
              onChange={(e) => setConfirmPin(cleanDigits(e.target.value).slice(0, 4))}
              placeholder="••••"
              className="h-11 text-lg font-mono tracking-[0.4em] bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
            />
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626]"
          >
            {errorMsg}
          </div>
        )}

        <Button
          type="submit"
          disabled={busy}
          className="w-full h-12 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-sm font-extrabold"
        >
          <CheckCircle2 className="h-4 w-4" />
          {busy ? 'Saving New PIN...' : 'Save New PIN'}
        </Button>
      </form>

      <a
        href={ADMIN_SUPPORT_TEL}
        className="w-full h-10 rounded-xl border border-[#333333]/25 bg-[#F5F5F5]/60 text-[#333333] hover:bg-[#F5F5F5] hover:text-[#0A0A0A] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
      >
        <PhoneCall className="h-3.5 w-3.5 text-[#D4AF37]" />
        Need help? Call Admin ({ADMIN_SUPPORT_PHONE_DISPLAY})
      </a>
    </div>
  );
};
