import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  Lock,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { buildOrderDeliverySummaryLine } from '../lib/deliveryUtils';
import {
  buildBuyerConfirmedDeliveryMessage,
  buildBuyerDisputeMessage,
  buildVendorMarkedDeliveredMessage,
  formatSnapshotTimestamp,
} from '../lib/orderSnapshot';
import {
  EGO_OLE_SUPPORT_PHONE_DISPLAY,
  buildWhatsAppReceiptSupportUrl,
  getUnifiedOrderPaymentState,
} from '../lib/receipt';
import { formatNaira, formatWhatsAppUrl } from '../lib/utils';
import { getShortPaymentMethodLabel } from '../lib/trustAndWallet';
import { getDerivedPaymentControls } from '../lib/vendorPlans';
import { Order } from '../types/market';
import { OrderReceiptModal } from './OrderReceiptModal';
import { EscrowProgressStepper } from './TrustSignals';
import { Button } from './ui/button';
import { Card } from './ui/card';

const EGO_OLE_SUPPORT_WA = '2349116586105';

interface BuyerSafePayOrdersSectionProps {
  excludeOrderId?: string;
}

export const BuyerSafePayOrdersSection: React.FC<BuyerSafePayOrdersSectionProps> = ({
  excludeOrderId,
}) => {
  const {
    orders,
    user,
    stalls,
    activeActorId,
    paymentSettings,
    buyerConfirmDelivery,
    buyerReportOrderIssue,
    attachOrderVerificationCode,
  } = useMarket();

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [disputeDraftOrderId, setDisputeDraftOrderId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);

  const paymentControls = getDerivedPaymentControls(paymentSettings);
  const paymentMessagesEnabled = paymentControls.paymentMessagesEnabled;
  const showDigitalReceipt = paymentControls.showDigitalReceipt;
  const sendReceiptToWhatsApp = paymentControls.sendReceiptToWhatsApp;

  const { guestSubscriberId, localOrderIds } = useMemo(() => {
    let subId = '';
    const recentIds = new Set<string>();
    try {
      subId = localStorage.getItem('ego_ole_guest_subscriber_id_v1') || '';
      const rawRecent = localStorage.getItem('ego_ole_recent_orders_v1');
      if (rawRecent) {
        const parsed = JSON.parse(rawRecent) as Array<{ id?: string; orderCode?: string }>;
        if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            if (entry?.id) recentIds.add(entry.id);
            if (entry?.orderCode) recentIds.add(entry.orderCode);
          }
        }
      }
    } catch {
      // ignore storage errors
    }
    return { guestSubscriberId: subId, localOrderIds: recentIds };
  }, [orders.length]);

  const myStallIds = useMemo(() => {
    if (!activeActorId) return new Set<string>();
    return new Set(
      stalls
        .filter((s) => s.ownerId === activeActorId || s.vendorId === activeActorId)
        .map((s) => s.id)
    );
  }, [stalls, activeActorId]);

  const safePayOrders = useMemo(() => {
    const map = new Map<string, Order>();
    for (const ord of orders) {
      if (excludeOrderId && (ord.id === excludeOrderId || ord.orderCode === excludeOrderId)) continue;
      const isOwnVendorStall = myStallIds.has(ord.stallId);
      const placedByMe =
        (user?.uid && ord.buyerOwnerId === user.uid) ||
        (activeActorId && ord.buyerOwnerId === activeActorId) ||
        (guestSubscriberId && ord.buyerOwnerId === guestSubscriberId) ||
        ord.buyerOwnerId === 'guest' ||
        localOrderIds.has(ord.id) ||
        localOrderIds.has(ord.orderCode);
      if (!placedByMe) continue;
      if (isOwnVendorStall && !localOrderIds.has(ord.id) && ord.buyerOwnerId !== guestSubscriberId) continue;

      const dedupeKey = ord.orderCode || ord.id;
      const existing = map.get(dedupeKey);
      if (!existing) {
        map.set(dedupeKey, ord);
      } else {
        const isBetter =
          Boolean(ord.paidAtMs && !existing.paidAtMs) ||
          Boolean(ord.receiptImageUrl && !existing.receiptImageUrl) ||
          (ord.directPayStatus === 'paid' && existing.directPayStatus !== 'paid') ||
          (ord.deliveryStatus === 'confirmed_by_buyer' && existing.deliveryStatus !== 'confirmed_by_buyer') ||
          (ord.status === 'confirmed' && existing.status === 'pending');
        if (isBetter) {
          map.set(dedupeKey, ord);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const timeA = a.snapshotTimestamp || a.paidAtMs || 0;
      const timeB = b.snapshotTimestamp || b.paidAtMs || 0;
      return timeB - timeA;
    });
  }, [orders, excludeOrderId, myStallIds, user?.uid, activeActorId, guestSubscriberId, localOrderIds]);

  const activeReceiptOrder = useMemo(
    () => (receiptOrderId ? safePayOrders.find((o) => o.id === receiptOrderId) || null : null),
    [receiptOrderId, safePayOrders]
  );

  if (safePayOrders.length === 0) {
    return null;
  }

  const handleConfirmDelivery = async (ord: Order) => {
    setActionError(null);
    setBusyOrderId(ord.id);
    try {
      await buyerConfirmDelivery(ord.id);
      if (disputeDraftOrderId === ord.id) {
        setDisputeDraftOrderId(null);
        setDisputeReason('');
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to confirm delivery right now.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleSubmitDispute = async (ord: Order) => {
    const cleanReason = disputeReason.trim();
    if (!cleanReason) {
      setActionError('Please describe the delivery issue so Admin can hold funds and review.');
      return;
    }
    setActionError(null);
    setBusyOrderId(ord.id);
    try {
      await buyerReportOrderIssue(ord.id, cleanReason);
      setDisputeDraftOrderId(null);
      setDisputeReason('');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to submit delivery dispute right now.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <>
      <Card className="p-5 sm:p-6 border-2 border-[#D4AF37] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#D4AF37]" />
              My Orders &amp; Delivery Confirmation ({safePayOrders.length})
            </h2>
            <p className="text-xs sm:text-sm text-[#333333] dark:text-[#F5F5F5]/85 mt-0.5">
              Track your Direct Pay &amp; Safe Pay orders, download receipts, and confirm delivery once your items arrive.
            </p>
          </div>
          <span className="rounded bg-[#0A0A0A] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
            MY ORDERS
          </span>
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-3.5 py-2.5 text-xs font-bold text-[#DC2626] dark:text-[#FCA5A5]"
          >
            {actionError}
          </div>
        )}

        <div className="space-y-3.5">
          {safePayOrders.slice(0, 15).map((ord) => {
            const isBusy = busyOrderId === ord.id;
            const sizeDisplay = ord.variantLabel || ord.unit;
            const paymentState = getUnifiedOrderPaymentState(ord);
            const isDelivered = ord.deliveryStatus === 'delivered';
            const isConfirmedByBuyer = paymentState.isReleased;
            const isDisputed = paymentState.isDisputed;
            const isCancelled = paymentState.isCancelled;

            const msg4a = buildVendorMarkedDeliveredMessage({
              orderId: ord.orderCode,
              itemName: ord.itemName,
              sizeLabel: sizeDisplay,
              totalAmount: ord.totalAmount,
              stallName: ord.stallName,
            });
            const msg4b = buildBuyerConfirmedDeliveryMessage({
              orderId: ord.orderCode,
              totalAmount: ord.totalAmount,
            });
            const msg4c = buildBuyerDisputeMessage({
              orderId: ord.orderCode,
              itemName: ord.itemName,
              sizeLabel: sizeDisplay,
              totalAmount: ord.totalAmount,
              stallName: ord.stallName,
              reason: ord.disputeReason,
            });

            return (
              <div
                key={ord.id}
                className="rounded-xl border border-[#333333]/25 dark:border-[#333333] bg-[#F5F5F5]/70 dark:bg-[#111111] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-[#0A0A0A] text-[#D4AF37]">
                        {ord.orderCode}
                      </span>
                      <span
                        className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded"
                        style={{
                          backgroundColor: paymentState.badgeBg,
                          color: paymentState.badgeText,
                        }}
                      >
                        {paymentState.badgeLabel}
                      </span>
                      {ord.verificationCode && (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded border border-[#D4AF37]/60 text-[#0A0A0A] dark:text-[#D4AF37]">
                          Code: {ord.verificationCode}
                        </span>
                      )}
                    </div>

                    <p className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      {ord.itemName} ({sizeDisplay}) × {ord.quantity}
                    </p>
                    <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/85 flex flex-wrap items-center gap-1.5">
                      <span>Stall: {ord.stallName}</span>
                      <span>·</span>
                      <span>{buildOrderDeliverySummaryLine(ord)}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {ord.snapshotTimestamp
                          ? formatSnapshotTimestamp(ord.snapshotTimestamp)
                          : 'Recent'}
                      </span>
                    </p>
                    {(ord.buyerAddress || ord.buyerTown || ord.buyerState) && (
                      <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]/80">
                        Destination:{' '}
                        {[ord.buyerAddress, ord.buyerTown, ord.buyerState ? `${ord.buyerState} State` : '']
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-base sm:text-lg font-extrabold text-[#D4AF37]">
                      {formatNaira(ord.totalAmount)}
                    </p>
                    <p className="text-[10px] font-bold text-[#333333] dark:text-[#F5F5F5]/75">
                      Items {formatNaira(ord.productPrice)} + Delivery{' '}
                      {formatNaira(ord.deliveryFee || 0)}
                    </p>
                    <p className="text-[10px] font-bold uppercase text-[#15803D] dark:text-[#4ADE80] inline-flex items-center gap-1">
                      <Lock className="h-3 w-3" />
                      {ord.paymentType === 'direct'
                        ? 'Direct Bank Transfer to Vendor'
                        : `${getShortPaymentMethodLabel(ord.paymentMethod)} · Secured by ${
                            ord.escrowBankName || paymentSettings.bankName || 'Partner Bank'
                          }`}
                    </p>
                  </div>
                </div>

                {ord.paymentType === 'safe_pay' && <EscrowProgressStepper order={ord} compact />}

                {/* Receipt & WhatsApp Actions */}
                {(showDigitalReceipt || sendReceiptToWhatsApp) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {showDigitalReceipt && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setReceiptOrderId(ord.id)}
                        className="bg-[#0A0A0A] hover:bg-[#1F1F1F] text-[#D4AF37] border border-[#D4AF37] font-extrabold text-xs"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        Receipt &amp; QR
                      </Button>
                    )}
                    {sendReceiptToWhatsApp && (
                      <a
                        href={buildWhatsAppReceiptSupportUrl(ord)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#25D366] hover:bg-[#20BD5A] text-[#FFFFFF] text-xs font-extrabold"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Send Safe Pay Receipt to EGO OLE ({EGO_OLE_SUPPORT_PHONE_DISPLAY})
                      </a>
                    )}
                  </div>
                )}

                {/* Message 4a when vendor marked delivered */}
                {isDelivered && paymentState.isPaid && (
                  <div className="rounded-lg bg-[#0A0A0A] text-[#FFFFFF] p-3 border border-[#D4AF37] space-y-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                      Delivery Notice from {ord.stallName}
                    </p>
                    <p className="text-xs text-[#F5F5F5] leading-relaxed">{msg4a}</p>
                  </div>
                )}

                {/* Action Buttons only when payment is verified & awaiting buyer delivery decision */}
                {paymentState.isPaid && !isConfirmedByBuyer && !isDisputed && !isCancelled && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleConfirmDelivery(ord)}
                        className="bg-[#16A34A] hover:bg-[#16A34A]/90 text-[#FFFFFF] font-extrabold text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        CONFIRM DELIVERY
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => {
                          setActionError(null);
                          setDisputeDraftOrderId((prev) => (prev === ord.id ? null : ord.id));
                        }}
                        className="border-[#DC2626] text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10 font-extrabold text-xs"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        NOT DELIVERED / ISSUE
                      </Button>
                    </div>

                    {disputeDraftOrderId === ord.id && (
                      <div className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/5 p-3 space-y-2.5">
                        <label
                          htmlFor={`dispute-reason-${ord.id}`}
                          className="block text-xs font-extrabold text-[#DC2626] dark:text-[#FCA5A5]"
                        >
                          Describe the issue (funds will remain ON HOLD while Admin reviews):
                        </label>
                        <input
                          id={`dispute-reason-${ord.id}`}
                          type="text"
                          value={disputeReason}
                          onChange={(e) => setDisputeReason(e.target.value)}
                          placeholder="e.g. Item has not arrived / wrong size or quantity"
                          className="w-full h-10 rounded-lg border border-[#DC2626]/40 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-xs font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleSubmitDispute(ord)}
                            className="bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] font-extrabold text-xs"
                          >
                            Submit Issue &amp; Hold Funds
                          </Button>
                          <button
                            type="button"
                            onClick={() => {
                              setDisputeDraftOrderId(null);
                              setDisputeReason('');
                            }}
                            className="h-9 px-3 text-xs font-bold text-[#333333] dark:text-[#F5F5F5] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Message 4b after buyer confirms delivery */}
                {isConfirmedByBuyer && (
                  <div className="rounded-lg bg-[#0A0A0A] text-[#FFFFFF] p-3.5 border border-[#16A34A] space-y-2.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#25D366]">
                      Delivery Confirmed — Escrow Release Notice to Vendor
                    </p>
                    <p className="text-xs text-[#F5F5F5] leading-relaxed">{msg4b}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {paymentMessagesEnabled && (
                        <a
                          href={formatWhatsAppUrl(ord.vendorPhone, msg4b)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#25D366] hover:bg-[#25D366]/90 text-[#FFFFFF] text-xs font-extrabold"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Send Release Notice to {ord.stallName} on WhatsApp
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            void navigator.clipboard.writeText(msg4b);
                            setCopiedOrderId(ord.id);
                            window.setTimeout(() => setCopiedOrderId(null), 2000);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] text-xs font-bold cursor-pointer hover:bg-[#D4AF37]/10"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedOrderId === ord.id ? 'Copied!' : 'Copy Message'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Dispute Hold Status & Support Alert */}
                {isDisputed && (
                  <div className="rounded-lg border-2 border-[#DC2626] bg-[#DC2626]/10 p-3.5 space-y-2.5">
                    <p className="text-xs font-extrabold text-[#DC2626] dark:text-[#FCA5A5]">
                      Dispute Opened — Funds Stay ON HOLD in EGO OLE Safe Pay (Admin Notified)
                    </p>
                    <p className="text-xs text-[#0A0A0A] dark:text-[#F5F5F5] leading-relaxed">
                      {msg4c}
                    </p>
                    <a
                      href={`https://wa.me/${EGO_OLE_SUPPORT_WA}?text=${encodeURIComponent(msg4c)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0A0A0A] dark:bg-[#D4AF37] text-[#FFFFFF] dark:text-[#0A0A0A] text-xs font-extrabold"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Send Dispute Alert to EGO OLE Admin (0911 658 6105)
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <OrderReceiptModal
        order={activeReceiptOrder}
        isOpen={Boolean(activeReceiptOrder)}
        onClose={() => setReceiptOrderId(null)}
        onVerificationCodeIssued={attachOrderVerificationCode}
      />
    </>
  );
};
