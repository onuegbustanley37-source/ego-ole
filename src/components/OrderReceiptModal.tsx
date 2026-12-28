import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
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
  fetchLiveOrderStatusFromServer,
  formatReceiptDateTime,
  getReceiptVerifyUrl,
  getUnifiedOrderPaymentState,
  requestOrderVerificationCodeFromServer,
  shareReceiptPng,
} from '../lib/receipt';
import { formatNaira } from '../lib/utils';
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
  const { paymentSettings, currentBuyer, currentVendor, user } = useMarket();
  const { sendReceiptToWhatsApp } = getDerivedPaymentControls(paymentSettings);
  const [resolvedCode, setResolvedCode] = useState<string>('');
  const [livePatch, setLivePatch] = useState<Partial<Order> | null>(null);
  const [liveSyncing, setLiveSyncing] = useState(false);
  const [liveSyncedAt, setLiveSyncedAt] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Pull logged-in account phone automatically (NOT typed checkout phone when logged in)
  const loggedInAccountPhone = useMemo(() => {
    const raw =
      (currentBuyer?.phone || '').trim() ||
      (currentVendor?.phone || '').trim() ||
      (user?.phone || '').trim();
    return raw;
  }, [currentBuyer?.phone, currentVendor?.phone, user?.phone]);

  const effectiveOrder = useMemo<Order | null>(() => {
    if (!order) return null;
    const merged: Order = livePatch ? { ...order, ...livePatch } : { ...order };
    const code = (merged.verificationCode || resolvedCode || '').trim().toUpperCase();
    const accountPhone = (
      loggedInAccountPhone ||
      merged.buyerAccountPhone ||
      merged.buyerPhone ||
      ''
    ).trim();
    return {
      ...merged,
      ...(code ? { verificationCode: code } : {}),
      ...(accountPhone ? { buyerAccountPhone: accountPhone } : {}),
    };
  }, [order, livePatch, resolvedCode, loggedInAccountPhone]);

  const paymentState = useMemo(
    () => getUnifiedOrderPaymentState(effectiveOrder),
    [effectiveOrder]
  );

  const syncLiveStatus = useCallback(async (target: Order) => {
    setLiveSyncing(true);
    try {
      const live = await fetchLiveOrderStatusFromServer(target.id, target.orderCode);
      if (live.ok && live.order) {
        setLivePatch(live.order);
        if (live.order.verificationCode) {
          setResolvedCode(live.order.verificationCode.trim().toUpperCase());
        }
        setLiveSyncedAt(live.liveMeta?.lagosDate || formatReceiptDateTime(Date.now()));
      }
    } finally {
      setLiveSyncing(false);
    }
  }, []);

  // Every time receipt opens, fetch live DB status so old screenshots cannot fake status
  useEffect(() => {
    if (!isOpen || !order) {
      setLivePatch(null);
      setLiveSyncedAt(null);
      return;
    }
    void syncLiveStatus(order);
  }, [isOpen, order?.id, order?.orderCode, syncLiveStatus]);

  // Issue or retrieve immutable 8-character server verification code
  useEffect(() => {
    if (!isOpen || !order) return;
    const knownCode = (livePatch?.verificationCode || order.verificationCode || '').trim().toUpperCase();
    if (knownCode) {
      setResolvedCode(knownCode);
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
  }, [isOpen, order?.id, order?.verificationCode, livePatch?.verificationCode, onVerificationCodeIssued]);

  const verifyUrl = useMemo(() => {
    if (!effectiveOrder) return '';
    return getReceiptVerifyUrl(
      effectiveOrder.orderCode || effectiveOrder.id,
      effectiveOrder.verificationCode
    );
  }, [effectiveOrder?.orderCode, effectiveOrder?.id, effectiveOrder?.verificationCode]);

  // Generate QR code image
  useEffect(() => {
    if (!isOpen || !verifyUrl) return;
    let cancelled = false;
    void QRCode.toDataURL(verifyUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0A0A0A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, verifyUrl]);

  if (!isOpen || !effectiveOrder) return null;

  const displayCode = (effectiveOrder.verificationCode || '').trim().toUpperCase();
  const displayAccountPhone =
    loggedInAccountPhone || effectiveOrder.buyerAccountPhone || effectiveOrder.buyerPhone || '—';
  const lagosTimestamp = formatReceiptDateTime(
    effectiveOrder.paidAtMs || effectiveOrder.snapshotTimestamp
  );
  const waUrl = buildWhatsAppReceiptSupportUrl(effectiveOrder);
  const pngOptions = { accountPhone: displayAccountPhone };

  const handleDownload = async () => {
    setDownloading(true);
    setActionNotice(null);
    try {
      await downloadReceiptPng(effectiveOrder, pngOptions);
      setActionNotice('Certificate receipt PNG downloaded.');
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
      const result = await shareReceiptPng(effectiveOrder, pngOptions);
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
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-[#0A0A0A] sm:bg-black/85 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="EGO OLE Official Certificate Receipt"
      onClick={onClose}
    >
      <div
        className="w-full min-h-full sm:min-h-0 sm:max-w-xl sm:max-h-[95dvh] rounded-none sm:rounded-2xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Close & Live Status Bar */}
        <div className="flex items-center justify-between px-4 pt-3 pb-1 shrink-0">
          <button
            type="button"
            disabled={liveSyncing}
            onClick={() => void syncLiveStatus(effectiveOrder)}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#D4AF37] hover:text-[#FDE047] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${liveSyncing ? 'animate-spin' : ''}`} />
            {liveSyncing ? 'Syncing live DB...' : liveSyncedAt ? 'Live DB Verified' : 'Refresh Status'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-[#FFFFFF] flex items-center justify-center cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Certificate Content */}
        <div className="flex-1 overflow-y-auto px-4 pb-5 sm:px-6 space-y-3.5">
          {/* Top-Center Logo & Certificate Title */}
          <div className="text-center space-y-2 pt-1">
            <div className="mx-auto h-14 w-14 rounded-full border-2 border-[#D4AF37] bg-[#0A0A0A] overflow-hidden flex items-center justify-center shadow-lg">
              <img
                src="/logo.png"
                alt="EGO OLE"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#D4AF37]">
                EGO OLE OFFICIAL CERTIFICATE
              </p>
              <h2 className="text-lg font-extrabold text-[#FFFFFF] leading-tight">
                {paymentState.isDirectPay ? 'DIRECT PAY RECEIPT' : 'SAFEPAY ESCROW RECEIPT'}
              </h2>
            </div>

            {/* Distinct SafePay vs DirectPay Banner */}
            <div
              className={`rounded-lg border px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wide ${
                paymentState.isDirectPay
                  ? 'border-[#60A5FA]/70 bg-[#1E3A8A]/70 text-[#DBEAFE]'
                  : 'border-[#D4AF37]/70 bg-[#14532D]/70 text-[#FDE68A]'
              }`}
            >
              {paymentState.receiptNotice}
            </div>

            {/* Live Status Badge */}
            <div>
              <span
                className="inline-block rounded-md px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider shadow"
                style={{ backgroundColor: paymentState.badgeBg, color: paymentState.badgeText }}
              >
                {paymentState.badgeLabel}
              </span>
            </div>
          </div>

          {/* Product Summary Card */}
          <div className="rounded-xl border border-[#D4AF37]/50 bg-[#141414] p-3 flex items-center gap-3">
            {effectiveOrder.productImageUrl ? (
              <img
                src={effectiveOrder.productImageUrl}
                alt={effectiveOrder.itemName}
                className="h-16 w-16 rounded-lg object-cover border border-[#D4AF37]/40 shrink-0 bg-[#0A0A0A]"
              />
            ) : (
              <div className="h-16 w-16 rounded-lg border border-[#D4AF37]/40 bg-[#0A0A0A] flex items-center justify-center text-[10px] font-bold text-[#D4AF37] shrink-0 text-center px-1">
                ITEM
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold text-[#FFFFFF] truncate">
                {effectiveOrder.itemName}
                {effectiveOrder.variantLabel ? ` (${effectiveOrder.variantLabel})` : ''}
              </p>
              <p className="text-xs text-[#CBD5E1]">
                Qty: <span className="font-bold text-[#FFFFFF]">{effectiveOrder.quantity}</span> ·{' '}
                {formatNaira(effectiveOrder.unitPrice)} each
              </p>
              <p className="font-mono text-xl font-extrabold text-[#D4AF37] mt-0.5">
                {formatNaira(effectiveOrder.totalAmount)}
              </p>
            </div>
          </div>

          {/* Certificate Fields Grid */}
          <div className="rounded-xl border border-[#D4AF37]/40 bg-[#121212] divide-y divide-[#D4AF37]/15 text-xs">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <span className="text-[#94A3B8]">Order ID</span>
              <span className="font-mono font-extrabold text-[#FFFFFF]">
                {effectiveOrder.orderCode || effectiveOrder.id}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <span className="text-[#94A3B8]">Reference ID</span>
              <span className="font-mono font-bold text-[#FFFFFF] truncate max-w-[60%] text-right">
                {paymentState.referenceText}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <span className="text-[#94A3B8]">Payment Method</span>
              <span className="font-bold text-[#FFFFFF] text-right">
                {paymentState.methodLabel}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <span className="text-[#94A3B8]">Date &amp; Time (Lagos)</span>
              <span className="font-semibold text-[#FFFFFF] text-right">{lagosTimestamp}</span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <span className="text-[#94A3B8]">Buyer Name</span>
              <span className="font-bold text-[#FFFFFF] text-right">
                {effectiveOrder.buyerName || 'Market Buyer'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <span className="text-[#94A3B8]">Buyer Account Phone</span>
              <span className="font-mono font-bold text-[#D4AF37] text-right">
                {displayAccountPhone}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <span className="text-[#94A3B8]">Vendor / Store</span>
              <span className="font-bold text-[#FFFFFF] text-right truncate max-w-[60%]">
                {effectiveOrder.stallName || effectiveOrder.vendorName || 'Vendor Stall'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <span className="text-[#94A3B8]">Vendor Phone</span>
              <span className="font-mono font-bold text-[#FFFFFF] text-right">
                {effectiveOrder.vendorPhone || '—'}
              </span>
            </div>
          </div>

          {/* Big 8-Character Verification Code + Scannable QR Code */}
          <div className="rounded-xl border-2 border-[#D4AF37] bg-[#141414] p-3.5 flex flex-col sm:flex-row items-center gap-3.5">
            <div className="bg-[#FFFFFF] p-1.5 rounded-lg shrink-0">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Receipt verification QR code"
                  className="h-28 w-28 object-contain"
                />
              ) : (
                <div className="h-28 w-28 flex items-center justify-center text-[10px] font-bold text-[#0A0A0A]">
                  QR Ready
                </div>
              )}
            </div>
            <div className="flex-1 text-center sm:text-left space-y-2 min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37] flex items-center justify-center sm:justify-start gap-1">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                Verification Code (8 Characters)
              </p>
              <p className="font-mono text-2xl sm:text-3xl font-black tracking-[0.18em] text-[#FFFFFF]">
                {displayCode || 'ISSUING...'}
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  disabled={!displayCode}
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] text-xs font-bold hover:bg-[#D4AF37]/10 disabled:opacity-50 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold hover:bg-[#D4AF37]/90"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Live Verify
                </Link>
              </div>
            </div>
          </div>

          {/* Anti-Fake Notice */}
          <div className="rounded-xl border border-[#DC2626]/60 bg-[#450A0A]/50 px-3 py-2 flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 text-[#FCA5A5] shrink-0 mt-0.5" />
            <p className="text-[11px] font-bold text-[#FECACA] leading-snug">
              Live status is fetched from EGO OLE servers every time this receipt opens. Never
              release goods based on static screenshots alone — scan QR or check code on /verify.
            </p>
          </div>

          {actionNotice && (
            <p className="text-center text-xs font-bold text-[#4ADE80]">{actionNotice}</p>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="w-full bg-[#141414] hover:bg-[#1F1F1F] text-[#D4AF37] border border-[#D4AF37] font-extrabold text-xs h-11"
            >
              <Download className="h-4 w-4" />
              {downloading ? 'Downloading...' : 'Download Certificate PNG'}
            </Button>
            <Button
              type="button"
              disabled={sharing}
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
        </div>
      </div>
    </div>
  );
};
