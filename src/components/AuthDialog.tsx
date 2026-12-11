import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, MessageCircle, Phone, PhoneCall, ShoppingBag, Store, User } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  ADMIN_SUPPORT_PHONE_DISPLAY,
  ADMIN_SUPPORT_TEL,
  cleanDigits,
} from '../lib/phoneAuth';
import { BrandLogo } from './BrandLogo';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';

export const AuthDialog: React.FC = () => {
  const {
    authModalOpen,
    setAuthModalOpen,
    authModalTab,
    setAuthModalTab,
    signInBuyer,
    enterVendorWithPhone,
    userNotificationPrefs,
    updateUserNotificationPrefs,
  } = useMarket();
  const navigate = useNavigate();

  const [buyerName, setBuyerName] = useState(userNotificationPrefs.displayName || '');
  const [phone, setPhone] = useState('');
  const [waOptIn, setWaOptIn] = useState<boolean>(
    userNotificationPrefs.whatsappOptIn !== false
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isVendorTab = authModalTab === 'vendor';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const digits = cleanDigits(phone);
    if (digits.length < 10) {
      setErrorMsg('Phone number must be at least 10 digits.');
      return;
    }

    if (!isVendorTab && buyerName.trim().length < 2) {
      setErrorMsg('Please enter your name (at least 2 characters).');
      return;
    }

    setBusy(true);
    try {
      if (isVendorTab) {
        await enterVendorWithPhone(digits);
        await updateUserNotificationPrefs({
          whatsappNumber: digits,
          whatsappOptIn: waOptIn,
        });
        setPhone('');
        setAuthModalOpen(false);
        navigate('/vendor/dashboard');
      } else {
        await signInBuyer({
          name: buyerName.trim(),
          phone: digits,
          whatsappOptIn: waOptIn,
        });
        setPhone('');
        setAuthModalOpen(false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isVendorTab
            ? 'Unable to log into vendor stall. Please try again.'
            : 'Unable to sign in. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={authModalOpen} onOpenChange={setAuthModalOpen}>
      <DialogContent className="max-w-md p-0 overflow-hidden border-2 border-[#D4AF37] bg-[#FFFFFF] text-[#0A0A0A]">
        {/* Black #0A0A0A Header */}
        <DialogHeader className="bg-[#0A0A0A] text-[#FFFFFF] px-5 py-4 pr-14 border-b border-[#333333]">
          <div className="flex items-center gap-3">
            <BrandLogo sizeClass="h-11 w-11" />
            <div>
              <DialogTitle className="text-lg font-extrabold text-[#FFFFFF]">
                {isVendorTab ? 'Vendor Login - For Sellers' : 'Buyer Sign In'}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#F5F5F5]">
                {isVendorTab
                  ? 'Log in to manage your stall, prices, and product pictures.'
                  : 'Sign in as a buyer to save alerts, cart, and market updates.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* White #FFFFFF Body */}
        <div className="p-5 sm:p-6 space-y-4 bg-[#FFFFFF] text-[#0A0A0A]">
          {/* Role Switcher Tabs: Buyer Sign In vs Vendor Login - For Sellers */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F5F5F5] p-1 border border-[#0A0A0A]/10">
            <button
              type="button"
              onClick={() => {
                setAuthModalTab('buyer');
                setErrorMsg(null);
              }}
              className={`h-10 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                !isVendorTab
                  ? 'bg-[#D4AF37] text-[#0A0A0A] shadow-sm'
                  : 'text-[#333333] hover:text-[#0A0A0A]'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
              <span>Buyer Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthModalTab('vendor');
                setErrorMsg(null);
              }}
              className={`h-10 rounded-lg px-2 text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isVendorTab
                  ? 'bg-[#0A0A0A] text-[#D4AF37] shadow-sm'
                  : 'text-[#333333] hover:text-[#0A0A0A]'
              }`}
            >
              <Store className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Vendor Login - For Sellers</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isVendorTab && (
              <div className="space-y-1.5">
                <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                  <User className="h-4 w-4 text-[#D4AF37]" />
                  Your Name
                </label>
                <Input
                  required
                  type="text"
                  maxLength={80}
                  value={buyerName}
                  onChange={(e) => {
                    setBuyerName(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="e.g. Chidi Okafor"
                  className="h-12 text-base bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-[#D4AF37]" />
                {isVendorTab ? 'Vendor Phone Number (WhatsApp)' : 'Phone Number (WhatsApp)'}
              </label>
              <Input
                required
                type="tel"
                inputMode="tel"
                maxLength={15}
                value={phone}
                onChange={(e) => {
                  setPhone(cleanDigits(e.target.value).slice(0, 15));
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="e.g. 0803 123 4567"
                className="h-12 text-base font-mono tracking-wide bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-[#25D366]/50 bg-[#25D366]/10 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={waOptIn}
                onChange={(e) => setWaOptIn(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#25D366] cursor-pointer"
              />
              <span className="text-xs font-bold text-[#0A0A0A] flex items-center gap-1.5 leading-snug">
                <MessageCircle className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                Send me market price updates on WhatsApp
              </span>
            </label>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-bold text-[#DC2626]"
              >
                {errorMsg}
              </div>
            )}

            <Button
              type="submit"
              disabled={busy}
              className="w-full h-13 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-base font-extrabold"
            >
              <span>
                {busy
                  ? isVendorTab
                    ? 'Opening Vendor Stall...'
                    : 'Signing In...'
                  : isVendorTab
                    ? 'Enter My Stall'
                    : 'Continue as Buyer'}
              </span>
              <ArrowRight className="h-5 w-5" />
            </Button>
          </form>

          <div className="pt-2 border-t border-[#F5F5F5]">
            <a
              href={ADMIN_SUPPORT_TEL}
              className="w-full h-10 rounded-xl border border-[#333333]/25 bg-[#F5F5F5]/60 text-[#333333] hover:bg-[#F5F5F5] hover:text-[#0A0A0A] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <PhoneCall className="h-3.5 w-3.5 text-[#D4AF37]" />
              Need help? Call / WhatsApp ({ADMIN_SUPPORT_PHONE_DISPLAY})
            </a>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
