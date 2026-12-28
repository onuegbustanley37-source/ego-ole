import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  INVALID_RECEIPT_MESSAGE,
  VerifyReceiptApiResult,
  verifyReceiptOnServer,
} from '../lib/receipt';
import { formatNaira } from '../lib/utils';
import { Button } from './ui/button';

interface VerifyReceiptBoxProps {
  initialOrderId?: string;
  initialCode?: string;
  autoSubmit?: boolean;
  compact?: boolean;
  title?: string;
}

export const VerifyReceiptBox: React.FC<VerifyReceiptBoxProps> = ({
  initialOrderId = '',
  initialCode = '',
  autoSubmit = false,
  compact = false,
  title = 'Verify Receipt (Live Check)',
}) => {
  const [orderIdInput, setOrderIdInput] = useState(initialOrderId);
  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifyReceiptApiResult | null>(null);
  const autoRanRef = useRef(false);

  const runVerify = async (rawOrderId: string, rawCode: string) => {
    const cleanOrder = rawOrderId.trim();
    const cleanCode = rawCode.trim().toUpperCase();
    if (!cleanOrder || !cleanCode) {
      setResult({
        valid: false,
        message: INVALID_RECEIPT_MESSAGE,
      });
      return;
    }
    setLoading(true);
    try {
      const apiRes = await verifyReceiptOnServer(cleanOrder, cleanCode);
      setResult(apiRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrderId) setOrderIdInput(initialOrderId);
  }, [initialOrderId]);

  useEffect(() => {
    if (initialCode) setCodeInput(initialCode.toUpperCase());
  }, [initialCode]);

  useEffect(() => {
    if (autoSubmit && !autoRanRef.current && initialOrderId && initialCode) {
      autoRanRef.current = true;
      void runVerify(initialOrderId, initialCode);
    }
  }, [autoSubmit, initialOrderId, initialCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVerify(orderIdInput, codeInput);
  };

  return (
    <div
      className={`rounded-2xl border-2 border-[#D4AF37]/70 bg-[#FFFFFF] dark:bg-[#0A0A0A] ${
        compact ? 'p-3.5 sm:p-4' : 'p-4 sm:p-6'
      } space-y-3.5`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3
            className={`${
              compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
            } font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2`}
          >
            <ShieldCheck className="h-5 w-5 text-[#D4AF37] shrink-0" />
            {title}
          </h3>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            Enter Order ID and 8-character Verification Code to check live payment status in EGO OLE.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-5">
          <label className="block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
            Order ID
          </label>
          <input
            type="text"
            value={orderIdInput}
            onChange={(e) => setOrderIdInput(e.target.value)}
            placeholder="e.g. EO-12345"
            className="w-full h-10 rounded-lg border border-[#CBD5E1] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#111111] px-3 text-xs font-mono font-bold text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
            Verification Code (8 Chars)
          </label>
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder="e.g. 7K4P-9X2M"
            className="w-full h-10 rounded-lg border border-[#CBD5E1] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#111111] px-3 text-xs font-mono font-extrabold tracking-wider uppercase text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-3 flex items-end">
          <Button
            type="submit"
            disabled={loading}
            className="w-full h-10 bg-[#0A0A0A] hover:bg-[#1F1F1F] text-[#D4AF37] border border-[#D4AF37] font-extrabold text-xs"
          >
            <Search className="h-3.5 w-3.5" />
            {loading ? 'Checking...' : 'Verify Receipt'}
          </Button>
        </div>
      </form>

      {result && !result.valid && (
        <div
          role="alert"
          className="rounded-xl border-2 border-[#DC2626] bg-[#FEF2F2] dark:bg-[#450A0A]/50 p-4 flex items-start gap-3"
        >
          <XCircle className="h-6 w-6 text-[#DC2626] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-[#991B1B] dark:text-[#FCA5A5]">
              {result.message || INVALID_RECEIPT_MESSAGE}
            </p>
            <p className="text-xs text-[#7F1D1D] dark:text-[#FECACA]">
              Verification code did not match any order. Do not release goods.
            </p>
          </div>
        </div>
      )}

      {result && result.valid && result.receipt && (
        <div
          className={`rounded-xl border-2 p-4 space-y-3 ${
            result.receipt.isPaid
              ? 'border-[#16A34A] bg-[#F0FDF4] dark:bg-[#052E16]/40'
              : 'border-[#EAB308] bg-[#FEFCE8] dark:bg-[#422006]/40'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {result.receipt.isPaid ? (
                <CheckCircle2 className="h-5 w-5 text-[#16A34A] shrink-0" />
              ) : (
                <ShieldAlert className="h-5 w-5 text-[#CA8A04] shrink-0" />
              )}
              <span className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {result.receipt.isPaid
                  ? 'VERIFIED AUTHENTIC EGO OLE RECEIPT'
                  : 'ORDER FOUND — AWAITING CONFIRMATION'}
              </span>
            </div>
            <span
              className="rounded px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide"
              style={{
                backgroundColor: result.receipt.badgeBg,
                color: result.receipt.badgeText,
              }}
            >
              {result.receipt.statusLabel}
            </span>
          </div>

          {result.receipt.receiptNotice && (
            <div
              className={`rounded-lg px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wide ${
                result.receipt.isDirectPay
                  ? 'bg-[#1D4ED8]/15 text-[#1E3A8A] dark:text-[#93C5FD]'
                  : 'bg-[#16A34A]/15 text-[#14532D] dark:text-[#86EFAC]'
              }`}
            >
              {result.receipt.receiptNotice}
            </div>
          )}

          {/* Product Summary */}
          <div className="flex items-center gap-3 pt-1">
            {result.receipt.productImageUrl && (
              <img
                src={result.receipt.productImageUrl}
                alt={result.receipt.itemName}
                className="h-12 w-12 rounded-lg object-cover border border-[#D4AF37]/50 shrink-0"
              />
            )}
            <div className="min-w-0 flex-1 text-xs">
              <p className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                {result.receipt.itemName} × {result.receipt.quantity}
              </p>
              <p className="font-mono text-base font-extrabold text-[#15803D] dark:text-[#4ADE80]">
                {formatNaira(result.receipt.totalAmount)}
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="inline-block rounded bg-[#16A34A]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#15803D] dark:text-[#4ADE80]">
                CODE MATCHED
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs pt-2 border-t border-black/10 dark:border-white/10">
            <div>
              <span className="text-[#475569] dark:text-[#94A3B8] font-semibold">Order ID:</span>{' '}
              <span className="font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {result.receipt.orderId}
              </span>
            </div>
            <div>
              <span className="text-[#475569] dark:text-[#94A3B8] font-semibold">Verification Code:</span>{' '}
              <span className="font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {result.receipt.verificationCode}
              </span>
            </div>
            <div>
              <span className="text-[#475569] dark:text-[#94A3B8] font-semibold">Date (Lagos):</span>{' '}
              <span className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {result.receipt.date}
              </span>
            </div>
            <div>
              <span className="text-[#475569] dark:text-[#94A3B8] font-semibold">Buyer Phone (Last 4):</span>{' '}
              <span className="font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {result.receipt.buyerPhoneMasked}
              </span>
            </div>
            <div>
              <span className="text-[#475569] dark:text-[#94A3B8] font-semibold">Vendor:</span>{' '}
              <span className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {result.receipt.vendorStallName}
              </span>
            </div>
            <div>
              <span className="text-[#475569] dark:text-[#94A3B8] font-semibold">Vendor Phone:</span>{' '}
              <span className="font-mono font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {result.receipt.vendorPhone || '—'}
              </span>
            </div>
            <div>
              <span className="text-[#475569] dark:text-[#94A3B8] font-semibold">Payment Method:</span>{' '}
              <span className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {result.receipt.paymentMethod}
              </span>
            </div>
            <div>
              <span className="text-[#475569] dark:text-[#94A3B8] font-semibold">Reference:</span>{' '}
              <span className="font-mono font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {result.receipt.reference}
              </span>
            </div>
          </div>

          {!result.receipt.isPaid && (
            <p className="text-xs font-extrabold text-[#92400E] dark:text-[#FDE047] pt-1">
              Warning: Payment is NOT yet confirmed in EGO OLE system. Do NOT release goods yet.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
