import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, Lock, ShieldCheck, MessageCircle } from 'lucide-react';
import { Card } from '../components/ui/card';

interface LegalDocumentPageProps {
  docType: 'terms' | 'refund';
}

export const LegalDocumentPage: React.FC<LegalDocumentPageProps> = ({ docType }) => {
  const isTerms = docType === 'terms';

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#16A34A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
        <span className="text-[11px] font-mono font-bold text-[#6B7280] dark:text-[#9CA3AF]">
          EGO OLE Ltd · Lagos, Nigeria
        </span>
      </div>

      <Card className="overflow-hidden border border-[#E5E7EB] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#111111]">
        <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-6 border-b border-[#16A34A]/50">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-lg bg-[#16A34A]/15 border border-[#16A34A]/50 flex items-center justify-center shrink-0">
              {isTerms ? (
                <FileText className="h-5 w-5 text-[#4ADE80]" />
              ) : (
                <ShieldCheck className="h-5 w-5 text-[#4ADE80]" />
              )}
            </div>
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#4ADE80]">
                EGO OLE Ltd · RC Number: Pending Registration
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#FFFFFF]">
                {isTerms ? 'Terms of Service' : 'Safe Pay Escrow & Refund Policy'}
              </h1>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6 text-sm text-[#374151] dark:text-[#E5E7EB] leading-relaxed">
          {isTerms ? (
            <>
              <section className="space-y-2">
                <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  1. Corporate Entity &amp; Marketplace Scope
                </h2>
                <p>
                  EGO OLE (<strong>https://www.egooleapp.com.ng</strong>) is operated by{' '}
                  <strong>EGO OLE Ltd</strong> (RC Number: Pending Registration), Lagos, Nigeria.
                  The platform connects Nigerian buyers with verified market merchants across Ariaria
                  (Aba), Onitsha Main, Ogbete (Enugu), Relief (Owerri), Eke Awka, and neighboring
                  regional markets.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  2. Vendor Verification (KYC) &amp; Merchant Conduct
                </h2>
                <p>
                  Merchants requesting the green Verified Vendor badge must submit a valid National
                  Identification Number (masked and stored only as last 4 digits), a live shop/stall
                  photograph, and verified phone ownership. Vendors must maintain accurate Naira
                  pricing, honor locked Safe Pay order quotes, and fulfill confirmed orders
                  promptly.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  3. Escrow Facilitation &amp; Acceptable Use
                </h2>
                <p>
                  All Safe Pay transactions follow the 4-stage Escrow lifecycle (Paid → In Escrow →
                  Delivered → Released). EGO OLE Ltd reserves the right to pause payouts, suspend
                  unverified stalls, or intervene in pricing/delivery disputes to protect buyers and
                  settlement banking partners.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  4. Merchant Statements &amp; Banking Partners
                </h2>
                <p>
                  Downloadable CSV and printable PDF transaction statements reflect orders logged
                  within the EGO OLE marketplace ledger. SME credit or working capital facilities
                  requested via <Link to="/partners" className="text-[#16A34A] font-bold hover:underline">/partners</Link>{' '}
                  remain subject to partner bank underwriting and regulatory KYC guidelines.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-2">
                <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                  <Lock className="h-4 w-4 text-[#16A34A]" />
                  1. Buyer Protection Guarantee
                </h2>
                <p>
                  Every payment completed through <strong>Pay Safely via EGO OLE</strong> (Bank
                  Transfer, Card, USSD, or Opay / Moniepoint) is held safely in Escrow until the
                  buyer inspects goods and confirms delivery.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  2. When Funds Are Released vs. Held
                </h2>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    <strong>Normal Release:</strong> After the vendor marks the order Delivered and
                    the buyer taps <em>Confirm Delivery</em>, escrow funds move immediately to the
                    vendor&apos;s Available Balance.
                  </li>
                  <li>
                    <strong>Automatic Dispute Hold:</strong> If goods do not arrive, are damaged, or
                    do not match the locked price/description, the buyer taps{' '}
                    <em>Not Delivered / Report Issue</em>. Funds lock automatically on hold for
                    compliance review.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  3. Refund Processing Timeline
                </h2>
                <p>
                  Approved buyer refunds are returned to the originating Nigerian bank account,
                  debit card, or Opay / Moniepoint wallet within <strong>1 to 3 business days</strong>{' '}
                  of dispute resolution.
                </p>
              </section>
            </>
          )}

          <div className="rounded-xl bg-[#F9FAFB] dark:bg-[#0A0A0A] border border-[#E5E7EB] dark:border-[#262626] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                EGO OLE Ltd · RC Number: Pending Registration · Lagos, Nigeria
              </p>
              <p className="text-[#4B5563] dark:text-[#9CA3AF] mt-0.5">
                Support Desk:{' '}
                <a
                  href="mailto:support@egooleapp.com.ng"
                  className="text-[#16A34A] font-bold hover:underline"
                >
                  support@egooleapp.com.ng
                </a>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/terms" className="font-bold text-[#16A34A] hover:underline">
                Terms
              </Link>
              <Link to="/privacy-policy" className="font-bold text-[#16A34A] hover:underline">
                Privacy
              </Link>
              <Link to="/refund-policy" className="font-bold text-[#16A34A] hover:underline">
                Refund Policy
              </Link>
              <a
                href="https://wa.me/2349116586105"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-bold text-[#16A34A] hover:underline"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                0911 658 6105
              </a>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};
