import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Store,
  User,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { cleanDigits } from '../lib/phoneAuth';
import {
  VENDOR_WHATSAPP_NUMBER_DISPLAY,
  VENDOR_WHATSAPP_ONBOARDING_URL,
} from '../types/market';
import { BrandLogo } from './BrandLogo';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface VendorOnboardingCardProps {
  compact?: boolean;
}

export const VendorOnboardingCard: React.FC<VendorOnboardingCardProps> = ({
  compact = false,
}) => {
  const { currentVendor, submitVendorOnboardingRequest } = useMarket();

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState(currentVendor?.brandName || '');
  const [phone, setPhone] = useState(currentVendor?.phone || '');
  const [marketOrStall, setMarketOrStall] = useState('');
  const [whatTheySell, setWhatTheySell] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const isExpanded = formOpen || submitted;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = cleanDigits(phone);
    if (name.trim().length < 2) {
      setError('Please enter your Name (at least 2 characters).');
      return;
    }
    if (digits.length < 10) {
      setError('Phone number must be at least 10 digits.');
      return;
    }
    if (marketOrStall.trim().length < 2) {
      setError('Please enter your Market / Stall name.');
      return;
    }
    if (whatTheySell.trim().length < 2) {
      setError('Please enter what you sell.');
      return;
    }

    setSubmitting(true);
    try {
      await submitVendorOnboardingRequest({
        name: name.trim(),
        phone: digits,
        marketOrStall: marketOrStall.trim(),
        whatTheySell: whatTheySell.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to send vendor request. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="become-a-vendor"
      className={compact ? 'mx-auto max-w-lg px-4 sm:px-6' : 'mx-auto max-w-7xl px-4 sm:px-6'}
    >
      <div className="rounded-2xl border-2 border-[#D9A441] bg-[#FFFFFF] text-[#0A0A0A] overflow-hidden shadow-md">
        {/* Compact Black #0A0A0A Header: Title + WhatsApp CTA (always visible) + Apply Inside App CTA */}
        <div
          className={`bg-[#0A0A0A] text-[#FFFFFF] ${isExpanded ? 'border-b-2 border-[#D9A441]' : ''} ${
            compact
              ? 'p-5 space-y-4'
              : 'p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <BrandLogo sizeClass="h-12 w-12 shrink-0" />
            <div className="min-w-0 space-y-1">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[#D9A441] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#0A0A0A]">
                <Store className="h-3.5 w-3.5" />
                Vendor Onboarding
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#FFFFFF]">
                Become a Vendor on EGO OLE?
              </h2>
            </div>
          </div>

          <div
            className={
              compact
                ? 'flex flex-col gap-2.5'
                : 'flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 shrink-0'
            }
          >
            <a
              href={VENDOR_WHATSAPP_ONBOARDING_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#25D366] text-[#FFFFFF] hover:bg-[#25D366]/90 text-sm font-extrabold transition-colors shadow-sm"
            >
              <MessageCircle className="h-5 w-5 shrink-0" />
              <span>Become a Vendor on WhatsApp</span>
            </a>

            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => {
                if (submitted) {
                  setSubmitted(false);
                  setFormOpen(true);
                } else {
                  setFormOpen((prev) => !prev);
                }
              }}
              className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-extrabold transition-colors cursor-pointer ${
                isExpanded
                  ? 'bg-[#D9A441] text-[#0A0A0A] border-2 border-[#D9A441]'
                  : 'bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#D9A441] hover:bg-[#D9A441]'
              }`}
            >
              <span>Apply Inside App</span>
              {isExpanded ? (
                <ChevronUp className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Expandable / Slide-open White #FFFFFF Form Area */}
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
            isExpanded ? 'grid-rows-[1fr] opacity-100 visible' : 'grid-rows-[0fr] opacity-0 invisible pointer-events-none'
          }`}
          aria-hidden={!isExpanded}
        >
          <div className="min-h-0 overflow-hidden">
            <div
              className={
                compact
                  ? 'p-5 bg-[#FFFFFF] text-[#0A0A0A]'
                  : 'p-5 sm:p-7 bg-[#FFFFFF] text-[#0A0A0A]'
              }
            >
                {submitted ? (
                  <div
                    data-testid="vendor-request-confirmation"
                    className="rounded-xl border-2 border-[#D9A441] bg-[#0A0A0A] text-[#FFFFFF] p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="h-10 w-10 rounded-full bg-[#25D366] text-[#FFFFFF] flex items-center justify-center shrink-0">
                          <CheckCircle2 className="h-6 w-6" />
                        </span>
                        <div className="space-y-1">
                          <p className="text-base sm:text-lg font-extrabold text-[#D9A441]">
                            Request Sent - Admin will contact you on WhatsApp 0911 658 6105
                          </p>
                          <p className="text-xs sm:text-sm text-[#F5F5F5]/90">
                            Once Admin approves your request, log in with your phone number to add products with price, photo, and quantity.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitted(false);
                          setFormOpen(false);
                        }}
                        className="text-xs font-bold text-[#F5F5F5]/80 hover:text-[#D9A441] underline underline-offset-2 shrink-0 cursor-pointer"
                      >
                        Close / Hide form
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <a
                        href={VENDOR_WHATSAPP_ONBOARDING_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#25D366] text-[#FFFFFF] hover:bg-[#25D366]/90 text-sm font-extrabold transition-colors"
                      >
                        <MessageCircle className="h-4 w-4 shrink-0" />
                        Chat on WhatsApp ({VENDOR_WHATSAPP_NUMBER_DISPLAY})
                      </a>
                      <Button
                        asChild
                        className="min-h-[44px] bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90 font-extrabold px-5"
                      >
                        <Link to="/vendor/login">
                          Enter My Stall
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </Button>
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitted(false);
                          setMarketOrStall('');
                          setWhatTheySell('');
                          setFormOpen(true);
                        }}
                        className="min-h-[44px] px-4 rounded-xl border border-[#FFFFFF]/25 text-xs font-bold text-[#F5F5F5] hover:border-[#D9A441] hover:text-[#D9A441] transition-colors cursor-pointer"
                      >
                        Send Another Request
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-[#0A0A0A]">
                          Apply Inside App
                        </h3>
                        <span className="text-xs font-semibold text-[#333333]">
                          · Quick approval · No email or OTP required
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFormOpen(false)}
                        className="text-xs font-bold text-[#333333] hover:text-[#0A0A0A] underline underline-offset-2 cursor-pointer"
                      >
                        Close / Hide form
                      </button>
                    </div>

                    <div
                      className={
                        compact
                          ? 'grid grid-cols-1 gap-3.5'
                          : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5'
                      }
                    >
                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-[#D9A441]" />
                          Name *
                        </label>
                        <Input
                          required
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="e.g. Chinedu Okafor"
                          className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D9A441]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-[#D9A441]" />
                          Phone (WhatsApp) *
                        </label>
                        <Input
                          required
                          type="tel"
                          inputMode="tel"
                          maxLength={15}
                          value={phone}
                          onChange={(e) => {
                            setPhone(cleanDigits(e.target.value).slice(0, 15));
                            if (error) setError(null);
                          }}
                          placeholder="e.g. 0803 123 4567"
                          className="h-11 font-mono bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D9A441]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#D9A441]" />
                          Market / Stall *
                        </label>
                        <Input
                          required
                          value={marketOrStall}
                          onChange={(e) => {
                            setMarketOrStall(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="e.g. Onitsha Main / Ogbete Enugu / Eke Awka"
                          className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D9A441]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Package className="h-3.5 w-3.5 text-[#D9A441]" />
                          What they sell *
                        </label>
                        <Input
                          required
                          value={whatTheySell}
                          onChange={(e) => {
                            setWhatTheySell(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="e.g. Rice, Garri, Palm Oil, Cakes"
                          className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D9A441]"
                        />
                      </div>
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#DC2626]"
                      >
                        {error}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <Button
                        type="submit"
                        disabled={submitting}
                        className="min-h-[44px] px-6 bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90 font-extrabold text-sm rounded-xl"
                      >
                        {submitting ? 'Sending Request...' : 'Submit Vendor Request'}
                        <ArrowRight className="h-4 w-4" />
                      </Button>

                      <button
                        type="button"
                        onClick={() => setFormOpen(false)}
                        className="text-xs font-bold text-[#333333] hover:text-[#0A0A0A] underline underline-offset-2 cursor-pointer"
                      >
                        Close / Hide form
                      </button>
                    </div>
                  </form>
                )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
