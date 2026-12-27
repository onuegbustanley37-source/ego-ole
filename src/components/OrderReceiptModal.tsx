import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMarket } from '../context/MarketContext';
import { getDerivedPaymentControls } from '../lib/vendorPlans';
import type { Order } from '../types/market';
import {
  EGO_OLE_SUPPORT_PHONE_DISPLAY,
  buildWhatsAppReceiptSupportUrl,
  downloadReceiptPng,
  generateReceiptPngDataUrl,
  getReceiptVerifyUrl,
  getUnifiedOrderPaymentState,
  requestOrderVerificationCodeFromServer,
  shareReceiptPng,
} from '../lib/receipt';
import { Button } from './ui/button';

interface OrderReceiptModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onVerificationCodeIssued?: (orderId: string, code: string) => void;
}

export const OrderReceiptModal: React.FC<OrderReceiptModalProps> = ({
  order,
  isOpen,
  onClose,
  onVerificationCodeIssued,
}) => {
  const { paymentSettings } = useMarket();
  const { sendReceiptToWhatsApp } = getDerivedPaymentControls(paymentSettings);
  const [resolvedCode, setResolvedCode] = useState<string>('');
  const [pngDataUrl, setPngDataUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const effectiveOrder = useMemo<Order | null>(() => {
    if (!order) return null;
    const code = (order.verificationCode || resolvedCode || '').trim().toUpperCase();
    return code && code !== order.verificationCode
      ? { ...order, verificationCode: code }
      : order;
  }, [order, resolvedCode]);

  const paymentState = useMemo(
    () => getUnifiedOrderPaymentState(effectiveOrder),
    [effectiveOrder]
  );

  // Sync verification code from server if missing (server generates immutable XXXX-XXXX)
  useEffect(() => {
    if (!isOpen || !order) return;
    if (order.verificationCode && order.verificationCode.trim()) {
      setResolvedCode(order.verificationCode.trim().toUpperCase());
      return;
    }
    let cancelled = false;
    setResolvedCode('');
    void requestOrderVerificationCodeFromServer(order).then((code) => {
      if (cancelled || !code) return;
      setResolvedCode(code);
      onVerificationCodeIssued?.(order.id, code);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, order?.id, order?.verificationCode, onVerificationCodeIssued]);

  // Regenerate bank-style PNG receipt whenever payment status, paid timestamp, or verification code changes
  useEffect(() => {
    if (!isOpen || !effectiveOrder) return;
    let cancelled = false;
    setGenerating(true);
    setActionNotice(null);
    void generateReceiptPngDataUrl(effectiveOrder)
      .then((url) => {
        if (!cancelled) setPngDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setActionNotice('Unable to render receipt image right now. Please try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    effectiveOrder?.id,
    effectiveOrder?.orderCode,
    effectiveOrder?.verificationCode,
    effectiveOrder?.escrowStatus,
    effectiveOrder?.paidAtMs,
    effectiveOrder?.directPayStatus,
    effectiveOrder?.paymentConfirmedByVendor,
    effectiveOrder?.deliveryStatus,
    effectiveOrder?.status,
    effectiveOrder?.paymentReference,
    effectiveOrder?.totalAmount,
  ]);

  if (!isOpen || !effectiveOrder) return null;

  const verifyUrl = getReceiptVerifyUrl(
    effectiveOrder.orderCode || effectiveOrder.id,
    effectiveOrder.verificationCode
  );
  const waUrl = buildWhatsAppReceiptSupportUrl(effectiveOrder);
  const displayCode = (effectiveOrder.verificationCode || '').trim().toUpperCase();

  const handleDownload = async () => {
    setDownloading(true);
    setActionNotice(null);
    try {
      await downloadReceiptPng(effectiveOrder);
      setActionNotice('Receipt PNG downloaded.');
    } catch {
      setActionNotice('Unable to download receipt image right now.');
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    setSharing(true);
    setActionNotice(null);
    try {
      const result = await shareReceiptPng(effectiveOrder);
      setActionNotice(
        result === 'shared'
          ? 'Receipt shared.'
          : 'Share not supported on this browser — receipt PNG downloaded instead.'
      );
    } catch {
      setActionNotice('Unable to share receipt image right now.');
    } finally {
      setSharing(false);
    }
  };

  const handleCopyCode = () => {
    if (!displayCode) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(displayCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="EGO OLE Order Receipt"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0A0A0A] px-4 py-3.5 flex items-center justify-between gap-3 border-b border-[#D4AF37]/40 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.png"
              alt="EGO OLE"
              className="h-8 w-8 rounded-full object-cover border border-[#D4AF37] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[#D4AF37] leading-tight truncate">
                {paymentState.isDirectPay ? 'DIRECT PAY RECEIPT' : 'SAFE PAY RECEIPT'}
              </p>
              <p className="text-[11px] text-[#FFFFFF]/80 font-mono truncate">
                {effectiveOrder.orderCode || effectiveOrder.id}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
              style={{ backgroundColor: paymentState.badgeBg, color: paymentState.badgeText }}
            >
              {paymentState.badgeLabel}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-[#FFFFFF] flex items-center justify-center cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Anti-fake warning */}
          <div className="rounded-xl border border-[#DC2626]/40 bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-3.5 py-2.5 flex items-start gap-2.5">
            <ShieldAlert className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="text-xs leading-snug">
              <p className="font-extrabold text-[#991B1B] dark:text-[#FCA5A5]">
                Do not trust screenshots alone. Verify code first.
              </p>
              <p className="text-[#7F1D1D] dark:text-[#FECACA] mt-0.5">
                VERIFY THIS RECEIPT - Scan QR or enter code on the EGO OLE app.
              </p>
            </div>
          </div>

          {/* Verification Code Box */}
          <div className="rounded-xl border border-[#D4AF37]/60 bg-[#0A0A0A] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#FFFFFF]/70 flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
                Server Verification Code
              </p>
              <p className="font-mono text-lg sm:text-xl font-extrabold tracking-widest text-[#D4AF37] mt-0.5">
                {displayCode || 'ISSUING...'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!displayCode}
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] text-xs font-bold hover:bg-[#D4AF37]/10 disabled:opacity-50 cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Code
                  </>
                )}
              </button>
              <Link
                to={`/verify/${encodeURIComponent(effectiveOrder.orderCode || effectiveOrder.id)}${displayCode ? `?code=${encodeURIComponent(displayCode)}` : ''}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold hover:bg-[#D4AF37]/90"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Verify Page
              </Link>
            </div>
          </div>

          {/* Generated PNG preview */}
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#111111] p-2.5 sm:p-3 flex flex-col items-center justify-center min-h-[260px]">
            {generating ? (
              <div className="flex flex-col items-center gap-2 py-12 text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
                <RefreshCw className="h-5 w-5 animate-spin text-[#D4AF37]" />
                Generating bank-style receipt image...
              </div>
            ) : pngDataUrl ? (
              <img
                src={pngDataUrl}
                alt={`EGO OLE Receipt ${effectiveOrder.orderCode || effectiveOrder.id}`}
                className="w-full max-w-[440px] h-auto rounded-lg shadow-md border border-[#E2E8F0] dark:border-[#333333]"
              />
            ) : (
              <p className="text-xs font-semibold text-[#64748B] py-10">
                Receipt preview unavailable.
              </p>
            )}
          </div>

          {actionNotice && (
            <p className="text-center text-xs font-bold text-[#15803D] dark:text-[#4ADE80]">
              {actionNotice}
            </p>
          )}

          {/* Action buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Button
              type="button"
              disabled={downloading || generating}
              onClick={() => void handleDownload()}
              className="w-full bg-[#0A0A0A] hover:bg-[#1F1F1F] text-[#D4AF37] border border-[#D4AF37] font-extrabold text-xs h-11"
            >
              <Download className="h-4 w-4" />
              {downloading ? 'Downloading...' : 'Download Receipt'}
            </Button>
            <Button
              type="button"
              disabled={sharing || generating}
              onClick={() => void handleShare()}
              className="w-full bg-[#D4AF37] hover:bg-[#C5A028] text-[#0A0A0A] font-extrabold text-xs h-11"
            >
              <Share2 className="h-4 w-4" />
              {sharing ? 'Preparing...' : 'Share Receipt'}
            </Button>
          </div>

          {sendReceiptToWhatsApp && (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#25D366] hover:bg-[#20BD5A] text-[#FFFFFF] text-xs sm:text-sm font-extrabold"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              {paymentState.isDirectPay
                ? `Send Direct Pay Receipt to EGO OLE (${EGO_OLE_SUPPORT_PHONE_DISPLAY})`
                : `Send Safe Pay Receipt to EGO OLE (${EGO_OLE_SUPPORT_PHONE_DISPLAY})`}
            </a>
          )}

          <p className="text-[11px] text-center text-[#64748B] dark:text-[#94A3B8] break-all">
            Public verify link: {verifyUrl}
          </p>
        </div>
      </div>
    </div>
  );
};
