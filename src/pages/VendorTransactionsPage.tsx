import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  Download,
  FileText,
  Landmark,
  Printer,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  formatBankPaymentMethodLabel,
  getOrderGrossSettlementAmount,
  getVendorTrustSummary,
  getVendorWalletMetrics,
} from '../lib/trustAndWallet';
import { downloadTransactionsCsv, resolveEscrowStatusLabel } from '../lib/statementExport';
import { formatNaira } from '../lib/utils';
import { PrintableStatementModal } from '../components/PrintableStatementModal';
import {
  EscrowProgressStepper,
  VendorTrustLine,
  VerifiedVendorBadge,
} from '../components/TrustSignals';
import { VendorSalesChart } from '../components/VendorSalesChart';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

type LedgerFilter = 'all' | 'escrow' | 'released' | 'disputed';

export const VendorTransactionsPage: React.FC = () => {
  const {
    user,
    currentVendor,
    activeActorId,
    stalls,
    orders,
    vendorKycRecords,
    paymentSettings,
  } = useMarket();

  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [statementOpen, setStatementOpen] = useState(false);

  const myStall = useMemo(() => {
    if (!activeActorId && !currentVendor) return undefined;
    return stalls.find(
      (s) =>
        (activeActorId && (s.ownerId === activeActorId || s.vendorId === activeActorId)) ||
        (currentVendor && (s.ownerId === currentVendor.id || s.vendorId === currentVendor.id))
    );
  }, [stalls, activeActorId, currentVendor]);

  const ownerIds = useMemo(
    () =>
      Array.from(
        new Set(
          [activeActorId, currentVendor?.id, currentVendor?.ownerId, myStall?.ownerId, myStall?.vendorId]
            .filter((x): x is string => Boolean(x))
        )
      ),
    [activeActorId, currentVendor, myStall]
  );

  const myOrders = useMemo(() => {
    if (!myStall && ownerIds.length === 0) return [];
    const ownerSet = new Set(ownerIds);
    return orders
      .filter(
        (o) =>
          (myStall && o.stallId === myStall.id) ||
          (o.vendorOwnerId && ownerSet.has(o.vendorOwnerId))
      )
      .sort((a, b) => (b.paidAtMs || b.snapshotTimestamp || 0) - (a.paidAtMs || a.snapshotTimestamp || 0));
  }, [orders, myStall, ownerIds]);

  const wallet = useMemo(
    () =>
      getVendorWalletMetrics({
        orders: myOrders,
        stallIds: myStall ? [myStall.id] : [],
        vendorOwnerIds: ownerIds,
      }),
    [myOrders, myStall, ownerIds]
  );

  const trustSummary = useMemo(() => {
    const kycRecord = ownerIds.map((id) => vendorKycRecords[id]).find(Boolean) || null;
    return getVendorTrustSummary({
      stall: myStall,
      vendor: currentVendor,
      kycRecord,
      orders: myOrders,
    });
  }, [myStall, currentVendor, vendorKycRecords, ownerIds, myOrders]);

  const filteredOrders = useMemo(() => {
    return myOrders.filter((ord) => {
      if (filter === 'all') return true;
      const isReleased =
        ord.escrowStatus === 'released' ||
        ord.deliveryStatus === 'confirmed_by_buyer' ||
        ord.status === 'completed';
      const isDisputed =
        ord.deliveryStatus === 'disputed' || ord.escrowStatus === 'on_hold_dispute';
      if (filter === 'released') return isReleased;
      if (filter === 'disputed') return isDisputed;
      if (filter === 'escrow') return ord.paymentType === 'safe_pay' && !isReleased && !isDisputed && ord.status !== 'cancelled';
      return true;
    });
  }, [myOrders, filter]);

  const vendorName = currentVendor?.brandName || myStall?.vendorName || user?.displayName || 'Registered Vendor';
  const stallName = myStall?.stallName || currentVendor?.brandName || 'My Market Stall';
  const vendorPhone = currentVendor?.phone || myStall?.phone || '';
  const marketName = myStall?.marketName || 'South East Market';

  if (!currentVendor && !myStall) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
        <Card className="p-6 sm:p-8 border border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-xl bg-[#F0FDF4] border border-[#16A34A]/30 text-[#16A34A] flex items-center justify-center">
            <Wallet className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Vendor Wallet &amp; Transaction Statement
            </h1>
            <p className="text-sm text-[#475569] max-w-md mx-auto">
              Sign in with your vendor phone number to view your escrow wallet balances, daily sales graph, and downloadable bank statements.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Button asChild className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-bold">
              <Link to="/vendor/dashboard">Sign In to Vendor Dashboard</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/partners">Banking Partners</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Corporate Emerald Header */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/vendor/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] dark:text-[#4ADE80] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Vendor Dashboard
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                downloadTransactionsCsv({
                  vendorName,
                  stallName,
                  orders: filteredOrders,
                  wallet,
                })
              }
              className="whitespace-nowrap shrink-0 border-[#CBD5E1] dark:border-[#333333] font-bold"
            >
              <Download className="h-3.5 w-3.5" />
              Download CSV
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setStatementOpen(true)}
              className="whitespace-nowrap shrink-0 bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-bold"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF Statement
            </Button>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="whitespace-nowrap shrink-0 border-[#16A34A]/40 text-[#15803D] dark:text-[#4ADE80] font-bold"
            >
              <Link to="/partners#vendor-loans">
                <Landmark className="h-3.5 w-3.5" />
                Apply for Vendor Loan
              </Link>
            </Button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#FFFFFF]">
                {stallName} · Wallet &amp; Transaction History
              </h1>
              {trustSummary.isVerified && <VerifiedVendorBadge />}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
              <span>{vendorName}</span>
              <span aria-hidden="true">·</span>
              <span>{marketName}</span>
              <span aria-hidden="true">·</span>
              <VendorTrustLine
                trustScore={trustSummary.trustScore}
                salesCount={trustSummary.salesCount}
                rating={trustSummary.rating}
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#16A34A]/25 bg-[#F0FDF4] dark:bg-[#052E16]/40 px-3.5 py-2 text-xs text-[#14532D] dark:text-[#86EFAC] inline-flex items-center gap-2 shrink-0">
            <ShieldCheck className="h-4 w-4 text-[#16A34A] shrink-0" />
            <span>Bank-ready verifiable ledger · NGN</span>
          </div>
        </div>
      </div>

      {/* 5 Wallet Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
        {[
          { label: 'Total Sales Today', val: formatNaira(wallet.todaySales), accent: false },
          { label: 'This Week', val: formatNaira(wallet.weekSales), accent: false },
          { label: 'This Month', val: formatNaira(wallet.monthSales), accent: false },
          { label: 'Pending Balance (Escrow)', val: formatNaira(wallet.pendingBalance), accent: false },
          { label: 'Available Balance', val: formatNaira(wallet.availableBalance), accent: true },
        ].map((kpi) => (
          <Card
            key={kpi.label}
            className={`p-4 space-y-1 border ${
              kpi.accent
                ? 'border-[#16A34A]/40 bg-[#F0FDF4] dark:bg-[#052E16]/35'
                : 'border-[#E2E8F0] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A]'
            }`}
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              {kpi.label}
            </p>
            <p
              className={`font-mono text-lg sm:text-xl font-extrabold tabular-nums ${
                kpi.accent
                  ? 'text-[#15803D] dark:text-[#4ADE80]'
                  : 'text-[#0F172A] dark:text-[#FFFFFF]'
              }`}
            >
              {kpi.val}
            </p>
          </Card>
        ))}
      </div>

      {/* 14-Day Sales Chart */}
      <VendorSalesChart series={wallet.dailySeries} />

      {/* Filter & Ledger */}
      <Card className="p-4 sm:p-6 border border-[#E2E8F0] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#16A34A]" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#FFFFFF]">
              Transaction Ledger ({filteredOrders.length})
            </h2>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'all', label: 'All Records' },
                { id: 'escrow', label: 'In Escrow' },
                { id: 'released', label: 'Released' },
                { id: 'disputed', label: 'Disputed' },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#16A34A] text-[#FFFFFF]'
                      : 'bg-[#F1F5F9] dark:bg-[#1E293B] text-[#334155] dark:text-[#CBD5E1] hover:bg-[#E2E8F0]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#333333] p-8 text-center space-y-2">
            <Banknote className="h-8 w-8 text-[#16A34A] mx-auto" />
            <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              No matching transactions in this view yet
            </p>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              When buyers order via Pay Safely via EGO OLE or WhatsApp locked price, every record is logged here for bank statements.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="hidden md:block overflow-x-auto border border-[#E2E8F0] dark:border-[#262626] rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] dark:bg-[#111827] border-b border-[#E2E8F0] dark:border-[#262626] text-[11px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                    <th className="py-3 px-3.5">Date</th>
                    <th className="py-3 px-3.5">Reference</th>
                    <th className="py-3 px-3.5">Item &amp; Buyer</th>
                    <th className="py-3 px-3.5">Method</th>
                    <th className="py-3 px-3.5">Escrow Status</th>
                    <th className="py-3 px-3.5 text-right">Settlement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#262626]">
                  {filteredOrders.map((ord) => {
                    const ts = ord.paidAtMs || ord.snapshotTimestamp || Date.now();
                    const dateStr = new Date(ts).toLocaleDateString('en-NG', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    });
                    const statusLabel = resolveEscrowStatusLabel(ord);
                    const isReleased = statusLabel === 'Released to Vendor';
                    const isDisputed = statusLabel === 'On Hold (Disputed)';
                    return (
                      <tr key={ord.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#111827]/60">
                        <td className="py-3 px-3.5 whitespace-nowrap text-[#475569] dark:text-[#94A3B8] tabular-nums">
                          {dateStr}
                        </td>
                        <td className="py-3 px-3.5 font-mono font-bold text-[#0F172A] dark:text-[#FFFFFF] whitespace-nowrap">
                          {ord.orderCode}
                        </td>
                        <td className="py-3 px-3.5">
                          <span className="font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                            {ord.itemName} ({ord.variantLabel || ord.unit}) × {ord.quantity}
                          </span>
                          <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {ord.buyerName || 'Market Buyer'} · {ord.buyerTown || ord.vendorTown || marketName}
                          </span>
                        </td>
                        <td className="py-3 px-3.5">
                          <span className="font-semibold text-[#0F172A] dark:text-[#E2E8F0] block">
                            {ord.paymentType === 'safe_pay'
                              ? formatBankPaymentMethodLabel(ord.paymentMethod)
                              : 'Direct / WhatsApp'}
                          </span>
                          {ord.paymentType === 'safe_pay' && (
                            <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                              Secured by {ord.escrowBankName || paymentSettings.bankName || 'Partner Bank'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              isDisputed
                                ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                : isReleased
                                  ? 'bg-[#DCFCE7] text-[#15803D]'
                                  : 'bg-[#F1F5F9] dark:bg-[#1E293B] text-[#334155] dark:text-[#CBD5E1]'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono font-extrabold text-[#15803D] dark:text-[#4ADE80] whitespace-nowrap tabular-nums">
                          {formatNaira(getOrderGrossSettlementAmount(ord))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden space-y-3">
              {filteredOrders.map((ord) => {
                const ts = ord.paidAtMs || ord.snapshotTimestamp || Date.now();
                const dateStr = new Date(ts).toLocaleDateString('en-NG', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                });
                return (
                  <div
                    key={ord.id}
                    className="rounded-xl border border-[#E2E8F0] dark:border-[#262626] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-[#15803D] dark:text-[#4ADE80]">
                          {ord.orderCode}
                        </span>
                        <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                          {ord.itemName} × {ord.quantity}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {dateStr} · {ord.buyerName || 'Market Buyer'}
                        </p>
                      </div>
                      <p className="font-mono text-sm font-extrabold text-[#0F172A] dark:text-[#FFFFFF] tabular-nums shrink-0">
                        {formatNaira(getOrderGrossSettlementAmount(ord))}
                      </p>
                    </div>
                    {ord.paymentType === 'safe_pay' && (
                      <EscrowProgressStepper order={ord} compact />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      <PrintableStatementModal
        open={statementOpen}
        onOpenChange={setStatementOpen}
        vendorName={vendorName}
        stallName={stallName}
        vendorPhone={vendorPhone}
        marketName={marketName}
        trustSummary={trustSummary}
        wallet={wallet}
        orders={filteredOrders}
      />
    </div>
  );
};
