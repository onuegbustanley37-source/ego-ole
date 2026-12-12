import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Landmark,
  Lock,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { getVendorTrustSummary, getVendorWalletMetrics } from '../lib/trustAndWallet';
import { formatNaira } from '../lib/utils';
import { VerifiedVendorBadge } from '../components/TrustSignals';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import type { BankPartnerInterestType } from '../types/market';

interface BankPartnerBrand {
  id: string;
  name: string;
  shortTag: string;
  focus: string;
  accentBg: string;
  accentText: string;
}

const PARTNER_BANK_SLOTS: BankPartnerBrand[] = [
  {
    id: 'access',
    name: 'Access Bank',
    shortTag: 'Settlement & Merchant Credit',
    focus: 'Commercial Escrow Accounts & SME Working Capital',
    accentBg: '#0F4C81',
    accentText: '#FFFFFF',
  },
  {
    id: 'firstbank',
    name: 'FirstBank',
    shortTag: 'SME Liquidity Partner',
    focus: 'Southeast Market Merchant Settlement & Agency Rail',
    accentBg: '#0B2E59',
    accentText: '#F5C451',
  },
  {
    id: 'gtbank',
    name: 'GTBank (GTCO)',
    shortTag: 'Instant Escrow & Payouts',
    focus: 'NIBSS Instant Settlement, Virtual Accounts & Trade Finance',
    accentBg: '#DD4F05',
    accentText: '#FFFFFF',
  },
  {
    id: 'opay',
    name: 'Opay',
    shortTag: 'Wallet & QR Acceptance',
    focus: 'Fast Phone-Number Transfers & Market Stall Collections',
    accentBg: '#1DCF9F',
    accentText: '#0A0A0A',
  },
  {
    id: 'moniepoint',
    name: 'Moniepoint',
    shortTag: 'POS & Business Banking',
    focus: 'Verified Merchant Wallets, POS Terminals & Inventory Loans',
    accentBg: '#1E40AF',
    accentText: '#FFFFFF',
  },
];

export const PartnersPage: React.FC = () => {
  const {
    currentVendor,
    activeActorId,
    stalls,
    orders,
    vendorKycRecords,
    submitBankPartnerInquiry,
    submitVendorLoanApplication,
    vendorLoanApplications,
    openVendorLogin,
  } = useMarket();

  // Partner Bank Contact Form State
  const [bankName, setBankName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [interest, setInterest] = useState<BankPartnerInterestType>('Escrow');
  const [notes, setNotes] = useState('');
  const [bankBusy, setBankBusy] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);
  const [bankSubmittedRef, setBankSubmittedRef] = useState<string | null>(null);

  // Vendor Loan Application State
  const myStall = useMemo(() => {
    if (!currentVendor) return null;
    const ownerId = activeActorId || currentVendor.id;
    return (
      stalls.find(
        (s) =>
          s.vendorId === currentVendor.id ||
          s.ownerId === ownerId ||
          s.ownerId === currentVendor.id
      ) || null
    );
  }, [currentVendor, activeActorId, stalls]);

  const myKycRecord = useMemo(() => {
    if (!currentVendor) return null;
    return (
      vendorKycRecords[currentVendor.id] ||
      (activeActorId ? vendorKycRecords[activeActorId] : undefined) ||
      null
    );
  }, [currentVendor, activeActorId, vendorKycRecords]);

  const vendorTrust = useMemo(
    () =>
      getVendorTrustSummary({
        stall: myStall,
        vendor: currentVendor,
        kycRecord: myKycRecord,
        orders,
      }),
    [myStall, currentVendor, myKycRecord, orders]
  );

  const vendorWallet = useMemo(() => {
    if (!currentVendor) return null;
    const ownerId = activeActorId || currentVendor.id;
    return getVendorWalletMetrics({
      orders,
      stallIds: myStall ? [myStall.id] : [],
      vendorOwnerIds: [currentVendor.id, ownerId].filter(Boolean),
    });
  }, [currentVendor, activeActorId, myStall, orders]);

  const myLoanApplications = useMemo(() => {
    if (!currentVendor) return [];
    return vendorLoanApplications.filter(
      (a) => a.vendorId === currentVendor.id
    );
  }, [vendorLoanApplications, currentVendor]);

  const [loanAmount, setLoanAmount] = useState('250000');
  const [loanMonths, setLoanMonths] = useState('6');
  const [loanPurpose, setLoanPurpose] = useState('Bulk market stock expansion & seasonal goods');
  const [loanBusy, setLoanBusy] = useState(false);
  const [loanError, setLoanError] = useState<string | null>(null);
  const [loanSuccessRef, setLoanSuccessRef] = useState<string | null>(null);

  const handleBankInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankError(null);
    setBankSubmittedRef(null);

    if (!bankName.trim()) {
      setBankError('Please enter your bank or fintech institution name.');
      return;
    }
    if (!contactPerson.trim()) {
      setBankError('Please enter the contact person name and role.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setBankError('Please enter a valid institutional email address.');
      return;
    }

    setBankBusy(true);
    try {
      const created = await submitBankPartnerInquiry({
        bankName: bankName.trim(),
        contactPerson: contactPerson.trim(),
        email: email.trim(),
        interest,
        notes: notes.trim() || undefined,
      });
      setBankSubmittedRef(created.id.toUpperCase());
      setBankName('');
      setContactPerson('');
      setEmail('');
      setNotes('');
    } catch (err) {
      setBankError(
        err instanceof Error ? err.message : 'Unable to submit partnership inquiry.'
      );
    } finally {
      setBankBusy(false);
    }
  };

  const handleVendorLoanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoanError(null);
    setLoanSuccessRef(null);

    const parsedAmount = Number(loanAmount);
    const parsedMonths = Number(loanMonths);

    if (!Number.isFinite(parsedAmount) || parsedAmount < 10000) {
      setLoanError('Minimum working capital request is ₦10,000.');
      return;
    }
    if (!Number.isFinite(parsedMonths) || parsedMonths < 1 || parsedMonths > 24) {
      setLoanError('Repayment duration must be between 1 and 24 months.');
      return;
    }
    if (!loanPurpose.trim()) {
      setLoanError('Please state what the inventory or stall loan is for.');
      return;
    }

    setLoanBusy(true);
    try {
      const created = await submitVendorLoanApplication({
        requestedAmountNaira: parsedAmount,
        purpose: loanPurpose.trim(),
        repaymentMonths: parsedMonths,
        monthlySalesNaira: vendorWallet?.monthSales || 0,
        stallName: myStall?.stallName || currentVendor?.brandName,
      });
      setLoanSuccessRef(created.id.toUpperCase());
    } catch (err) {
      setLoanError(
        err instanceof Error ? err.message : 'Unable to submit loan application.'
      );
    } finally {
      setLoanBusy(false);
    }
  };

  return (
    <div className="bg-[#FFFFFF] dark:bg-[#0A0A0A] min-h-screen">
      {/* Institutional Emerald + White Hero */}
      <section className="border-b border-[#E5E7EB] dark:border-[#262626] bg-gradient-to-b from-[#F0FDF4] via-[#FFFFFF] to-[#FFFFFF] dark:from-[#062815]/40 dark:via-[#0A0A0A] dark:to-[#0A0A0A]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-lg border border-[#16A34A]/30 bg-[#FFFFFF] dark:bg-[#111111] px-3 py-1.5 text-xs font-extrabold text-[#15803D] dark:text-[#4ADE80]">
            <Landmark className="h-4 w-4 shrink-0" />
            <span>Banking Partners &amp; Merchant Credit Infrastructure</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-4">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] leading-tight">
                Partner with EGO OLE to bank Southeast Nigeria&apos;s verified market merchants
              </h1>
              <p className="text-sm sm:text-base text-[#374151] dark:text-[#D1D5DB] leading-relaxed max-w-2xl">
                EGO OLE connects buyers and NIN-verified traders across Ariaria, Onitsha Main,
                Ogbete, Relief, and Eke Awka with buyer-protected escrow checkout, verifiable
                transaction ledgers, and downloadable merchant statements ready for SME underwriting.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#partner-contact"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] px-5 py-2.5 text-sm font-extrabold transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Become a Partner Bank</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="#vendor-loans"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#16A34A]/40 bg-[#FFFFFF] dark:bg-[#111111] hover:bg-[#F0FDF4] dark:hover:bg-[#16A34A]/10 text-[#15803D] dark:text-[#4ADE80] px-5 py-2.5 text-sm font-extrabold transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Vendor Loans</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              <Card className="p-4 border border-[#E5E7EB] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#111111] shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-lg bg-[#16A34A]/10 text-[#16A34A] flex items-center justify-center shrink-0">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      Escrow Settlement Flow
                    </p>
                    <p className="text-[11px] text-[#4B5563] dark:text-[#9CA3AF] mt-0.5 leading-relaxed">
                      Paid → In Escrow → Delivered → Released. Funds remain ring-fenced until the
                      buyer confirms receipt.
                    </p>
                  </div>
                </div>
              </Card>

              <Card className="p-4 border border-[#E5E7EB] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#111111] shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-lg bg-[#16A34A]/10 text-[#16A34A] flex items-center justify-center shrink-0">
                    <BadgeCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      NIN + Shop Photo + Phone KYC
                    </p>
                    <p className="text-[11px] text-[#4B5563] dark:text-[#9CA3AF] mt-0.5 leading-relaxed">
                      Every Verified Vendor holds masked NIN checks, physical market stall photo
                      verification, and live trust scoring.
                    </p>
                  </div>
                </div>
              </Card>

              <Card className="p-4 border border-[#E5E7EB] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#111111] shadow-xs sm:col-span-2 lg:col-span-1">
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-lg bg-[#16A34A]/10 text-[#16A34A] flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      Bank-Ready CSV &amp; PDF Statements
                    </p>
                    <p className="text-[11px] text-[#4B5563] dark:text-[#9CA3AF] mt-0.5 leading-relaxed">
                      Merchants export verifiable daily sales graphs, escrow balances, and
                      transaction logs for credit scoring.
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-12">
        {/* Section 1: Partner Banks - Coming Soon */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#16A34A]">
                Financial Institutions
              </p>
              <h2 className="text-2xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1">
                Partner Banks — Coming Soon
              </h2>
              <p className="text-xs sm:text-sm text-[#4B5563] dark:text-[#9CA3AF] mt-1">
                Integration placeholders prepared for leading Nigerian commercial banks and payment fintechs.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#16A34A]/30 bg-[#F0FDF4] dark:bg-[#16A34A]/15 px-3 py-1.5 text-xs font-bold text-[#15803D] dark:text-[#4ADE80] self-start sm:self-auto whitespace-nowrap">
              <Lock className="h-3.5 w-3.5" />
              Bank API Integration Ready
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {PARTNER_BANK_SLOTS.map((bank) => (
              <Card
                key={bank.id}
                className="p-4 border border-[#E5E7EB] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#111111] flex flex-col justify-between gap-3 hover:border-[#16A34A]/50 transition-colors"
              >
                <div className="space-y-3">
                  {/* Custom crisp SVG corporate emblem */}
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="h-10 w-10 rounded-lg flex items-center justify-center font-extrabold text-xs tracking-tight shrink-0"
                      style={{ backgroundColor: bank.accentBg, color: bank.accentText }}
                      aria-hidden="true"
                    >
                      <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none">
                        <rect
                          x="4"
                          y="10"
                          width="28"
                          height="18"
                          rx="3"
                          stroke="currentColor"
                          strokeWidth="2.2"
                        />
                        <path d="M4 16h28" stroke="currentColor" strokeWidth="2.2" />
                        <circle cx="11" cy="22" r="2" fill="currentColor" />
                      </svg>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#9CA3AF]">
                      Coming Soon
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      {bank.name}
                    </h3>
                    <p className="text-[11px] font-bold text-[#16A34A] mt-0.5">
                      {bank.shortTag}
                    </p>
                  </div>
                </div>

                <p className="text-[11px] text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed border-t border-[#F3F4F6] dark:border-[#262626] pt-2.5">
                  {bank.focus}
                </p>
              </Card>
            ))}
          </div>
        </section>

        {/* Section 2: Become a Partner Bank - Contact Us + Vendor Loans */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Become a Partner Bank - Contact Us Form */}
          <Card
            id="partner-contact"
            className="p-6 sm:p-7 border border-[#E5E7EB] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#111111] shadow-sm space-y-5"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16A34A]">
                <Building2 className="h-4 w-4" />
                Institutional Partnerships
              </div>
              <h2 className="text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Become a Partner Bank — Contact Us
              </h2>
              <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                Connect directly with EGO OLE Ltd (Lagos, Nigeria) for escrow settlement accounts,
                instant collection rails, or SME merchant loan origination.
              </p>
            </div>

            {bankError && (
              <div
                role="alert"
                className="rounded-lg border border-[#DC2626]/40 bg-[#FEF2F2] dark:bg-[#DC2626]/10 px-3.5 py-2.5 text-xs font-bold text-[#DC2626] dark:text-[#FCA5A5]"
              >
                {bankError}
              </div>
            )}

            {bankSubmittedRef && (
              <div className="rounded-lg border border-[#16A34A]/40 bg-[#F0FDF4] dark:bg-[#16A34A]/10 px-4 py-3 text-xs text-[#14532D] dark:text-[#BBF7D0] space-y-1">
                <p className="font-extrabold flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
                  Partnership Inquiry Logged — Ref {bankSubmittedRef}
                </p>
                <p>
                  Our Lagos partnerships desk will reach out within 1 business day via{' '}
                  <strong>support@egooleapp.com.ng</strong>.
                </p>
              </div>
            )}

            <form onSubmit={handleBankInquirySubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  Bank / Fintech Name *
                </label>
                <Input
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. Access Bank Plc / Moniepoint MFB"
                  required
                  className="bg-[#FFFFFF] dark:bg-[#0A0A0A] border-[#D1D5DB] dark:border-[#333333] focus-visible:ring-[#16A34A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    Contact Person *
                  </label>
                  <Input
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="Full Name &amp; Title"
                    required
                    className="bg-[#FFFFFF] dark:bg-[#0A0A0A] border-[#D1D5DB] dark:border-[#333333]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    Institutional Email *
                  </label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="partnerships@bank.com"
                    required
                    className="bg-[#FFFFFF] dark:bg-[#0A0A0A] border-[#D1D5DB] dark:border-[#333333]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  What you want to partner on *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Escrow', 'Payments', 'Loans'] as BankPartnerInterestType[]).map((opt) => {
                    const active = interest === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setInterest(opt)}
                        className={`rounded-lg py-2.5 px-3 text-xs font-extrabold border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#16A34A] bg-[#16A34A] text-[#FFFFFF]'
                            : 'border-[#E5E7EB] dark:border-[#333333] bg-[#F9FAFB] dark:bg-[#0A0A0A] text-[#374151] dark:text-[#D1D5DB] hover:border-[#16A34A]/50'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  Integration Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share preferred settlement SLA, virtual account API scope, or SME credit pilot region..."
                  className="w-full rounded-md border border-[#D1D5DB] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 py-2 text-xs text-[#0A0A0A] dark:text-[#FFFFFF] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
                />
              </div>

              <Button
                type="submit"
                disabled={bankBusy}
                className="w-full bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold h-11"
              >
                {bankBusy ? 'Submitting Inquiry...' : 'Submit Partner Bank Inquiry'}
              </Button>
            </form>
          </Card>

          {/* Vendor Loans Section */}
          <Card
            id="vendor-loans"
            className="p-6 sm:p-7 border border-[#E5E7EB] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#111111] shadow-sm space-y-5"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16A34A]">
                <TrendingUp className="h-4 w-4" />
                SME Working Capital
              </div>
              <h2 className="text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Vendor Loans
              </h2>
              <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                Need loan to grow your stall? Verified vendors can apply using their live EGO OLE
                escrow sales history and trust score.
              </p>
            </div>

            {!currentVendor ? (
              <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262626] bg-[#F9FAFB] dark:bg-[#0A0A0A] p-5 space-y-3">
                <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Sign in as a Verified Vendor to apply
                </p>
                <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
                  Verified EGO OLE vendors with NIN, shop photo, and phone verification unlock
                  pre-qualified working capital requests backed by their transaction ledger.
                </p>
                <Button
                  type="button"
                  onClick={openVendorLogin}
                  className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold"
                >
                  Vendor Login / Open Stall
                </Button>
              </div>
            ) : !vendorTrust.isVerified ? (
              <div className="rounded-xl border border-[#D97706]/30 bg-[#FFFBEB] dark:bg-[#D97706]/10 p-5 space-y-3">
                <p className="text-sm font-extrabold text-[#92400E] dark:text-[#FCD34D]">
                  Verification Required Before Applying
                </p>
                <p className="text-xs text-[#78350F] dark:text-[#FDE68A] leading-relaxed">
                  Complete your NIN + Shop Photo + Phone verification in your Vendor Dashboard to
                  unlock your green Verified Vendor badge and SME loan eligibility.
                </p>
                <Link
                  to="/vendor/dashboard#kyc-verification"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] px-4 py-2 text-xs font-extrabold whitespace-nowrap"
                >
                  Complete KYC Verification
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#16A34A]/30 bg-[#F0FDF4] dark:bg-[#16A34A]/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {myStall?.stallName || currentVendor.brandName}
                      </span>
                      <VerifiedVendorBadge compact />
                    </div>
                    <p className="text-[11px] font-semibold text-[#15803D] dark:text-[#4ADE80]">
                      {vendorTrust.trustLine}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] font-bold uppercase text-[#6B7280] dark:text-[#9CA3AF]">
                      Tracked Month Sales
                    </p>
                    <p className="text-sm font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] tabular-nums">
                      {formatNaira(vendorWallet?.monthSales || 0)}
                    </p>
                  </div>
                </div>

                {loanError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#DC2626]/40 bg-[#FEF2F2] dark:bg-[#DC2626]/10 px-3.5 py-2.5 text-xs font-bold text-[#DC2626] dark:text-[#FCA5A5]"
                  >
                    {loanError}
                  </div>
                )}

                {loanSuccessRef && (
                  <div className="rounded-lg border border-[#16A34A]/40 bg-[#F0FDF4] dark:bg-[#16A34A]/10 px-4 py-3 text-xs text-[#14532D] dark:text-[#BBF7D0] space-y-1">
                    <p className="font-extrabold flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
                      Loan Application Received — Ref {loanSuccessRef}
                    </p>
                    <p>
                      Your verified sales ledger and statement metrics have been attached for
                      partner bank review.
                    </p>
                  </div>
                )}

                <form onSubmit={handleVendorLoanSubmit} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Loan Amount Requested (₦) *
                      </label>
                      <Input
                        type="number"
                        min={10000}
                        step={5000}
                        value={loanAmount}
                        onChange={(e) => setLoanAmount(e.target.value)}
                        required
                        className="font-mono bg-[#FFFFFF] dark:bg-[#0A0A0A]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Repayment Term (Months) *
                      </label>
                      <select
                        value={loanMonths}
                        onChange={(e) => setLoanMonths(e.target.value)}
                        className="h-10 w-full rounded-md border border-[#D1D5DB] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        <option value="3">3 Months</option>
                        <option value="6">6 Months</option>
                        <option value="9">9 Months</option>
                        <option value="12">12 Months</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      Business Purpose *
                    </label>
                    <Input
                      value={loanPurpose}
                      onChange={(e) => setLoanPurpose(e.target.value)}
                      placeholder="e.g. Restock rice, palm oil, and bulk wholesale bags"
                      required
                      className="bg-[#FFFFFF] dark:bg-[#0A0A0A]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Link
                      to="/vendor/transactions"
                      className="text-xs font-bold text-[#16A34A] hover:underline inline-flex items-center gap-1"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Download Bank Statement first
                    </Link>
                    <Button
                      type="submit"
                      disabled={loanBusy}
                      className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold px-5"
                    >
                      {loanBusy ? 'Submitting...' : 'Apply for Vendor Loan'}
                    </Button>
                  </div>
                </form>

                {myLoanApplications.length > 0 && (
                  <div className="border-t border-[#E5E7EB] dark:border-[#262626] pt-3 space-y-2">
                    <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      Your Submitted Loan Requests ({myLoanApplications.length})
                    </p>
                    <div className="space-y-2">
                      {myLoanApplications.slice(0, 3).map((app) => (
                        <div
                          key={app.id}
                          className="rounded-lg border border-[#E5E7EB] dark:border-[#262626] bg-[#F9FAFB] dark:bg-[#0A0A0A] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                              {formatNaira(app.requestedAmountNaira)} · {app.repaymentMonths} mo
                            </p>
                            <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate">
                              {app.purpose}
                            </p>
                          </div>
                          <span className="text-[11px] font-extrabold uppercase text-[#16A34A] shrink-0">
                            {app.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        </section>
      </div>
    </div>
  );
};
