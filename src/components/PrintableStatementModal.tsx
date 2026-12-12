import React from 'react';
import { Download, Printer, ShieldCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import { Order } from '../types/market';
import { formatNaira } from '../lib/utils';
import {
  getOrderGrossSettlementAmount,
  getShortPaymentMethodLabel,
  VendorTrustSummary,
  VendorWalletMetrics,
} from '../lib/trustAndWallet';
import { downloadTransactionsCsv, resolveEscrowStatusLabel } from '../lib/statementExport';

interface PrintableStatementModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vendorName: string;
  stallName: string;
  vendorPhone: string;
  marketName: string;
  trustSummary: VendorTrustSummary;
  wallet: VendorWalletMetrics;
  orders: Order[];
}

export const PrintableStatementModal: React.FC<PrintableStatementModalProps> = ({
  open,
  onOpenChange,
  vendorName,
  stallName,
  vendorPhone,
  marketName,
  trustSummary,
  wallet,
  orders,
}) => {
  const generatedAt = new Date().toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadCsv = () => {
    downloadTransactionsCsv({
      vendorName,
      stallName,
      orders,
      wallet,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden bg-[#FFFFFF] text-[#0F172A] border border-[#E2E8F0] print:border-0 print:shadow-none">
        <div className="px-6 py-4 pr-14 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-extrabold text-[#0F172A] flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#16A34A]" />
              Merchant Account Statement (Bank Loan Ready)
            </DialogTitle>
            <DialogDescription className="text-xs text-[#475569]">
              Print or save as PDF for bank credit underwriting, or export CSV records.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDownloadCsv}
              className="whitespace-nowrap shrink-0 border-[#CBD5E1] text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handlePrintPdf}
              className="whitespace-nowrap shrink-0 bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-bold"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </Button>
          </div>
        </div>

        <div className="p-6 max-h-[78vh] overflow-y-auto space-y-5 bg-[#FFFFFF] text-[#0F172A] print:max-h-none print:overflow-visible print:p-0">
          {/* Statement Corporate Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#15803D]">
                EGO OLE Ltd · Verified Merchant Ledger
              </p>
              <h2 className="text-xl font-extrabold text-[#0F172A] mt-1">{stallName}</h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Owner: {vendorName} · Phone: {vendorPhone || 'Registered Merchant'} · Market: {marketName}
              </p>
              <p className="text-xs font-semibold text-[#15803D] mt-1">
                KYC Status: {trustSummary.isVerified ? 'Verified (NIN + Shop + Phone)' : 'Standard'} ·{' '}
                {trustSummary.trustLine}
              </p>
            </div>
            <div className="text-left sm:text-right text-xs text-[#475569] space-y-0.5 tabular-nums">
              <p className="font-bold text-[#0F172A]">Statement Generated</p>
              <p>{generatedAt}</p>
              <p>Currency: NGN (Nigerian Naira)</p>
              <p>Total Records: {orders.length}</p>
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Today Sales', val: formatNaira(wallet.todaySales) },
              { label: 'This Week', val: formatNaira(wallet.weekSales) },
              { label: 'This Month', val: formatNaira(wallet.monthSales) },
              { label: 'Pending Escrow', val: formatNaira(wallet.pendingBalance) },
              { label: 'Available Payout', val: formatNaira(wallet.availableBalance) },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                  {item.label}
                </p>
                <p className="font-mono text-sm font-extrabold text-[#0F172A] mt-1 tabular-nums">
                  {item.val}
                </p>
              </div>
            ))}
          </div>

          {/* Ledger Table */}
          <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase text-[#475569]">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Order ID</th>
                  <th className="py-2.5 px-3">Item &amp; Buyer</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 px-3 text-center text-[#64748B]">
                      No settled or escrow transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  orders.map((ord) => {
                    const ts = ord.paidAtMs || ord.snapshotTimestamp || Date.now();
                    const dateLabel = new Date(ts).toLocaleDateString('en-NG', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    });
                    return (
                      <tr key={ord.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 px-3 whitespace-nowrap text-[#475569] tabular-nums">
                          {dateLabel}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-[#0F172A] whitespace-nowrap">
                          {ord.orderCode}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-semibold text-[#0F172A]">
                            {ord.itemName} × {ord.quantity}
                          </span>
                          <span className="block text-[11px] text-[#64748B]">
                            {ord.buyerName || 'Market Buyer'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-[#334155]">
                          {ord.paymentType === 'safe_pay'
                            ? getShortPaymentMethodLabel(ord.paymentMethod)
                            : 'Direct / WhatsApp'}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-semibold text-[#15803D]">
                            {resolveEscrowStatusLabel(ord)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#0F172A] whitespace-nowrap tabular-nums">
                          {formatNaira(getOrderGrossSettlementAmount(ord))}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-[#64748B] border-t border-[#E2E8F0] pt-3">
            Issued electronically by EGO OLE Ltd (Lagos, Nigeria) · support@egooleapp.com.ng · Escrow records reflect verified buyer orders and settlements.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
};
