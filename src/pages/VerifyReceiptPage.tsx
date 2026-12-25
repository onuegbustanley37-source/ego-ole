import React from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { VerifyReceiptBox } from '../components/VerifyReceiptBox';

export const VerifyReceiptPage: React.FC = () => {
  const { orderId } = useParams<{ orderId?: string }>();
  const [searchParams] = useSearchParams();
  const initialOrderId = (orderId || searchParams.get('orderId') || '').trim();
  const initialCode = (searchParams.get('code') || '').trim().toUpperCase();

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#334155] dark:text-[#CBD5E1] hover:text-[#D4AF37]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to EGO OLE
        </Link>
        <div className="flex items-center gap-2">
          <img
            src="/logo.png"
            alt="EGO OLE"
            className="h-7 w-7 rounded-full object-cover border border-[#D4AF37]"
          />
          <span className="text-xs font-extrabold tracking-wider text-[#0A0A0A] dark:text-[#D4AF37]">
            EGO OLE
          </span>
        </div>
      </div>

      <div className="rounded-2xl bg-[#0A0A0A] border-2 border-[#D4AF37] p-5 sm:p-6 text-[#FFFFFF] space-y-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-[#D4AF37]">
          <ShieldCheck className="h-4 w-4" />
          Official Receipt Verification
        </p>
        <h1 className="text-xl sm:text-2xl font-extrabold">
          Verify Safe Pay or Direct Pay Receipt
        </h1>
        <p className="text-xs sm:text-sm text-[#F5F5F5]/85">
          Check the Order ID and 8-character Verification Code directly against the EGO OLE live database before releasing goods.
        </p>
      </div>

      <VerifyReceiptBox
        initialOrderId={initialOrderId}
        initialCode={initialCode}
        autoSubmit={Boolean(initialOrderId && initialCode)}
        title="Enter Receipt Details"
      />
    </div>
  );
};
