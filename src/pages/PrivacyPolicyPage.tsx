import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldCheck, Smartphone, EyeOff, MessageCircle } from 'lucide-react';
import { Card } from '../components/ui/card';

export const PrivacyPolicyPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#D4AF37] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
        <span className="text-[11px] font-mono font-bold text-[#666666] dark:text-[#AAAAAA]">
          Last updated: December 2026
        </span>
      </div>

      <Card className="overflow-hidden border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#111111]">
        <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-6 border-b-2 border-[#D4AF37]">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-6 w-6 text-[#D4AF37]" />
            </div>
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#D4AF37]">
                EGO OLE Ltd · RC Number: Pending Registration · Lagos, Nigeria
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#FFFFFF]">
                Privacy Policy &amp; Data Protection
              </h1>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6 text-sm text-[#333333] dark:text-[#F5F5F5]/90 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              1. Overview
            </h2>
            <p>
              EGO OLE (accessible at <strong>https://www.egooleapp.com.ng</strong>), operated by{' '}
              <strong>EGO OLE Ltd</strong> (RC Number: Pending Registration), Lagos, Nigeria,
              provides live Nigerian market prices, Igbo 4-day market calendar tracking (Eke, Orie,
              Afor, Nkwo), Safe Pay buyer-protected escrow, and verified vendor stalls across
              Southeast Nigeria (Awka, Onitsha, Enugu, Owerri, Aba, and surrounding markets). We
              respect your privacy and collect only the data strictly required to operate the
              marketplace safely.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#D4AF37]" />
              2. Information We Collect
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Shoppers &amp; Buyers:</strong> Selected state/LGA filters, saved favorite
                items, shopping cart items, and optional price-drop notification preferences. If
                you place an order or opt in to WhatsApp price alerts, we store your name,
                WhatsApp number, and order snapshot (Order ID, item, stall, size/variant, locked
                price, timestamp).
              </li>
              <li>
                <strong>Vendors &amp; KYC Verification:</strong> Stall name, vendor display name,
                business phone number, market location, product listings, and prices. For Verified
                Vendor status, vendors provide shop photographs, phone verification, and an
                11-digit NIN that is immediately masked so only the last 4 digits (<code>ninLast4</code>)
                are retained for verification display. Your 4-digit PIN is salted and hashed
                client-side using PBKDF2 before storage and is never stored in plain text.
              </li>
              <li>
                <strong>Vendor Payout Bank Details:</strong> Bank account details provided by vendors
                for Safe Pay payouts are isolated to the vendor&apos;s private dashboard and EGO OLE
                escrow settlement workflow. They are never displayed publicly to buyers or shared
                in WhatsApp checkout messages.
              </li>
              <li>
                <strong>Authorized Administrators:</strong> Administrator email and salted PBKDF2
                password hashes or verified Google sign-in identity for moderation and platform
                management.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <EyeOff className="h-4 w-4 text-[#D4AF37]" />
              3. Location &amp; Home-Based Vendor Privacy
            </h2>
            <p>
              Home-based vendors may choose to hide their exact street coordinates. When privacy
              mode is active, EGO OLE displays only an approximate market or junction area on the
              map to protect vendor household privacy.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#D4AF37]" />
              4. Progressive Web App (PWA) &amp; Local Storage
            </h2>
            <p>
              EGO OLE runs strictly as a secure HTTPS Progressive Web App (installable via your
              browser&apos;s &quot;Add to Home Screen&quot; prompt). We do not distribute
              external APK files or collect invasive device identifiers. Browser local storage and
              service worker caches are used solely to retain your cart, theme preference, session
              state, and offline price viewing.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              5. How We Protect &amp; Share Data
            </h2>
            <p>
              We do not sell, rent, or trade personal data to third-party advertisers. All data
              transits over encrypted HTTPS and is secured via Supabase Row-Level Security policies.
              Order details are shared only between the buyer, the relevant stall vendor, and EGO
              OLE Safe Pay escrow verification when you initiate an order or WhatsApp checkout.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              6. Your Rights, Data Deletion &amp; Contact Us
            </h2>
            <p>
              You can clear your saved alerts, notification opt-ins, or vendor listings at any
              time from your Profile or Vendor Dashboard. To request permanent account or data
              deletion, or to report a privacy concern, contact us at{' '}
              <strong>support@egooleapp.com.ng</strong> or on our official WhatsApp:
            </p>
            <div className="rounded-xl bg-[#0A0A0A] text-[#FFFFFF] p-4 border border-[#D4AF37]/50 space-y-1.5 text-xs">
              <p>
                <strong>Entity:</strong> EGO OLE Ltd · RC Number: Pending Registration · Lagos, Nigeria
              </p>
              <p>
                <strong>Email:</strong>{' '}
                <a
                  href="mailto:support@egooleapp.com.ng"
                  className="text-[#D4AF37] hover:underline font-mono"
                >
                  support@egooleapp.com.ng
                </a>
              </p>
              <p className="flex items-center gap-1.5">
                <strong>Official WhatsApp:</strong>{' '}
                <a
                  href="https://wa.me/2349116586105?text=Hello%20EGO%20OLE%2C%20privacy%20inquiry"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#25D366] hover:underline font-bold"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  0911 658 6105
                </a>
              </p>
            </div>
          </section>
        </div>
      </Card>
    </div>
  );
};
