import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  Lock,
  MessageCircle,
  Upload,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { formatUploadErrorMessage, processStallImageFile } from '../lib/imageUpload';
import { formatDurationLabelFromHours, getBillingTypeLabel, inferBillingTypeFromPlan } from '../lib/vendorPlans';
import {
  initializePaystackTransaction,
  loadPaystackScript,
  normalizePaystackEmail,
} from '../lib/paystack';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';

export const PlanPaymentModal: React.FC = () => {
  const {
    activePlanModalPlan: rawModalPlan,
    vendorPlanDefinitions,
    closePlanPaymentModal,
    paymentSettings,
    currentVendor,
    user,
    submitBankTransferPlanPayment,
    completePaystackPlanPayment,
  } = useMarket();

  const activePlanModalPlan = rawModalPlan
    ? vendorPlanDefinitions.find((p) => p.id === rawModalPlan.id) || rawModalPlan
    : null;

  const [method, setMethod] = useState<'bank_transfer' | 'paystack'>('bank_transfer');
  const [accountRevealed, setAccountRevealed] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [showPaidForm, setShowPaidForm] = useState(true);

  const [senderName, setSenderName] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [reference, setReference] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!activePlanModalPlan) return;
    setMethod('bank_transfer');
    setAccountRevealed(false);
    setCopiedAccount(false);
    setShowPaidForm(true);
    setSenderName(currentVendor?.brandName || user?.displayName || '');
    setAmountPaid(String(activePlanModalPlan.amountNaira));
    setReference('');
    setProofImage('');
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [activePlanModalPlan?.id, activePlanModalPlan?.amountNaira, currentVendor?.brandName, user?.displayName]);

  if (!activePlanModalPlan) return null;

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(paymentSettings.accountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      setCopiedAccount(false);
    }
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploadingProof(true);
    try {
      const dataUrl = await processStallImageFile(file, 'advert');
      setProofImage(dataUrl);
    } catch (err) {
      setErrorMsg(formatUploadErrorMessage(err));
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitBankTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      await submitBankTransferPlanPayment({
        planId: activePlanModalPlan.id,
        senderName,
        amount: Number(amountPaid) || activePlanModalPlan.amountNaira,
        reference,
        proofImage,
      });
      setSuccessMsg(
        'Payment submitted! Status: Pending Approval. Admin will confirm your payment shortly.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit payment proof.');
    } finally {
      setBusy(false);
    }
  };

  const handlePayWithPaystack = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const payerEmail = normalizePaystackEmail(user?.email, currentVendor?.phone);
      const init = await initializePaystackTransaction({
        purpose: 'plan',
        email: payerEmail,
        amountNaira: activePlanModalPlan.amountNaira,
        planId: activePlanModalPlan.id,
        planName: activePlanModalPlan.name,
        vendorId: currentVendor?.id || user?.uid || 'vendor',
        customer: currentVendor?.brandName || user?.displayName || 'Vendor',
      });

      const pubKey = init.publicKey || (paymentSettings.paystackPublicKey || '').trim();
      if (!pubKey) {
        setErrorMsg(
          'Paystack public key is not configured yet. Set PAYSTACK_PUBLIC_KEY on the server or use Bank Transfer.'
        );
        setBusy(false);
        return;
      }

      const loaded = await loadPaystackScript();
      if (!loaded || !window.PaystackPop) {
        setErrorMsg('Unable to load Paystack checkout. Check your network or use Bank Transfer.');
        setBusy(false);
        return;
      }

      const handler = window.PaystackPop.setup({
        key: pubKey,
        email: payerEmail,
        amount: init.amountKobo,
        currency: 'NGN',
        ref: init.reference,
        metadata: {
          purpose: 'plan',
          planId: activePlanModalPlan.id,
          planName: activePlanModalPlan.name,
          vendorId: currentVendor?.id || user?.uid || 'vendor',
          mode: init.mode,
        },
        callback: (response) => {
          void (async () => {
            try {
              const verifyRef = response.reference || init.reference;
              await completePaystackPlanPayment({
                planId: activePlanModalPlan.id,
                reference: verifyRef,
                senderName: currentVendor?.brandName || user?.displayName || 'Vendor',
              });
              setSuccessMsg(
                `${activePlanModalPlan.name} verified & activated (${init.mode === 'live' ? 'Live' : 'Test Mode'})! Ref: ${verifyRef}`
              );
            } catch (err) {
              setErrorMsg(
                err instanceof Error
                  ? err.message
                  : 'Payment could not be verified on the server. Plan was NOT activated.'
              );
            } finally {
              setBusy(false);
            }
          })();
        },
        onClose: () => {
          setBusy(false);
          setErrorMsg(
            'Payment window closed before completion. Your plan remains UNPAID — click below to retry.'
          );
        },
      });
      handler.openIframe();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Paystack checkout failed.');
      setBusy(false);
    }
  };

  return (
    <Dialog open={Boolean(activePlanModalPlan)} onOpenChange={(open) => !open && closePlanPaymentModal()}>
      <DialogContent className="max-w-lg p-0 overflow-hidden border-2 border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A]">
        <DialogHeader className="bg-[#0A0A0A] text-[#FFFFFF] px-5 py-4 pr-14 border-b border-[#333333]">
          <DialogTitle className="text-lg font-extrabold text-[#FFFFFF] flex items-center justify-between gap-2">
            <span>Pay to Activate — {activePlanModalPlan.name}</span>
            <span className="font-mono text-[#D4AF37]">
              ₦{activePlanModalPlan.amountNaira.toLocaleString()}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-[#F5F5F5]">
            Choose Bank Transfer (manual confirmation) or instant Card / Transfer via Paystack.
          </DialogDescription>
        </DialogHeader>

        <div className="p-5 sm:p-6 space-y-4 max-h-[82vh] overflow-y-auto bg-[#FFFFFF] text-[#0A0A0A]">
          {/* Live Plan Limits Summary */}
          <div className="rounded-xl border border-[#D4AF37]/60 bg-[#F5F5F5] px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold text-[#0A0A0A]">
            <span>
              {getBillingTypeLabel(inferBillingTypeFromPlan(activePlanModalPlan))} ·{' '}
              {activePlanModalPlan.durationLabel ||
                formatDurationLabelFromHours(activePlanModalPlan.durationHours)}
            </span>
            <span>
              {activePlanModalPlan.productLimit < 0
                ? 'Unlimited products'
                : `Max ${activePlanModalPlan.productLimit} products`}
            </span>
            <span>
              {activePlanModalPlan.dailyUploadLimit < 0
                ? 'Unlimited/day upload'
                : `${activePlanModalPlan.dailyUploadLimit}/day upload`}
            </span>
            <span>
              {activePlanModalPlan.maxPhotosPerProduct}{' '}
              {activePlanModalPlan.maxPhotosPerProduct === 1 ? 'photo' : 'photos'} / product
            </span>
            <span>
              {(activePlanModalPlan.maxStalls ?? 1) < 0
                ? 'Unlimited stalls'
                : `Max ${activePlanModalPlan.maxStalls ?? 1} ${
                    (activePlanModalPlan.maxStalls ?? 1) === 1 ? 'stall' : 'stalls'
                  }`}
            </span>
            <span>3 days grace + 3% Safe Pay commission</span>
          </div>

          {/* Method Tabs */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setMethod('bank_transfer');
                setErrorMsg(null);
              }}
              className={`h-11 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                method === 'bank_transfer'
                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
                  : 'bg-[#F5F5F5] text-[#333333] hover:bg-[#F5F5F5]/80'
              }`}
            >
              <Building2 className="h-4 w-4" />
              Bank Transfer
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod('paystack');
                setErrorMsg(null);
              }}
              className={`h-11 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                method === 'paystack'
                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
                  : 'bg-[#F5F5F5] text-[#333333] hover:bg-[#F5F5F5]/80'
              }`}
            >
              <CreditCard className="h-4 w-4" />
              Paystack
            </button>
          </div>

          {successMsg ? (
            <div className="rounded-xl border-2 border-[#16A34A] bg-[#16A34A]/10 p-4 space-y-3">
              <div className="flex items-start gap-2 text-sm font-extrabold text-[#15803D]">
                <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
              <Button
                type="button"
                onClick={closePlanPaymentModal}
                className="w-full h-11 bg-[#0A0A0A] text-[#FFFFFF] hover:bg-[#0A0A0A]/90"
              >
                Done
              </Button>
            </div>
          ) : method === 'bank_transfer' ? (
            <div className="space-y-4">
              {/* Hidden Bank Details Box until clicked */}
              <div className="rounded-xl border-2 border-[#0A0A0A] bg-[#F5F5F5] p-4 space-y-3">
                {!accountRevealed ? (
                  <div className="text-center space-y-2.5">
                    <p className="text-xs font-semibold text-[#333333] flex items-center justify-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-[#D4AF37]" />
                      Account details are hidden for security until you click below.
                    </p>
                    <Button
                      type="button"
                      onClick={() => setAccountRevealed(true)}
                      className="w-full h-11 bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold"
                    >
                      <Eye className="h-4 w-4" />
                      Click to Reveal Account Details
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#333333] uppercase">Bank Name</span>
                      <span className="font-extrabold text-sm text-[#0A0A0A]">
                        {paymentSettings.bankName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#333333] uppercase">Account Name</span>
                      <span className="font-extrabold text-sm text-[#0A0A0A]">
                        {paymentSettings.accountName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#333333] uppercase">Account Number</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-base text-[#0A0A0A]">
                          {paymentSettings.accountNumber}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyAccount}
                          className="inline-flex items-center gap-1 rounded-md bg-[#0A0A0A] text-[#D4AF37] px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          {copiedAccount ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedAccount ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-[#333333]/15 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#333333] uppercase">Amount to Pay</span>
                      <span className="font-mono font-extrabold text-base text-[#D4AF37]">
                        ₦{activePlanModalPlan.amountNaira.toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {!showPaidForm ? (
                <Button
                  type="button"
                  onClick={() => setShowPaidForm(true)}
                  className="w-full h-11 bg-[#0A0A0A] text-[#FFFFFF] hover:bg-[#0A0A0A]/90 font-extrabold"
                >
                  I Have Paid
                </Button>
              ) : (
                <form
                  onSubmit={handleSubmitBankTransfer}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const target = e.target as HTMLElement | null;
                      const tag = target?.tagName?.toLowerCase() || '';
                      const type = (target as HTMLInputElement | HTMLButtonElement | null)?.type?.toLowerCase() || '';
                      if (tag !== 'textarea' && !(tag === 'button' && type === 'submit')) {
                        e.preventDefault();
                      }
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-extrabold text-[#0A0A0A] block">
                        Sender Name *
                      </label>
                      <Input
                        required
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="Name on your bank account"
                        className="h-10 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-extrabold text-[#0A0A0A] block">
                        Amount Paid (₦) *
                      </label>
                      <Input
                        required
                        type="number"
                        min={activePlanModalPlan.amountNaira}
                        value={amountPaid}
                        onChange={(e) => setAmountPaid(e.target.value)}
                        className="h-10 font-mono bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-extrabold text-[#0A0A0A] block">
                      Transaction Reference (optional)
                    </label>
                    <Input
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="e.g. UBA-9981203"
                      className="h-10 font-mono bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] block">
                      Upload Proof / Receipt Screenshot
                    </label>
                    <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#333333]/40 bg-[#F5F5F5] px-4 py-3 text-xs font-bold text-[#0A0A0A] hover:border-[#D4AF37] cursor-pointer">
                      <Upload className="h-4 w-4 text-[#D4AF37]" />
                      <span>
                        {uploadingProof
                          ? 'Compressing receipt...'
                          : proofImage
                            ? 'Receipt Attached (Click to replace)'
                            : 'Choose Receipt Photo (JPG / PNG / HEIC)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*,.heic,.heif"
                        onChange={handleProofUpload}
                        className="hidden"
                      />
                    </label>
                    {proofImage && (
                      <div className="relative h-28 w-full overflow-hidden rounded-lg border border-[#333333]/20 bg-[#0A0A0A]">
                        <img
                          src={proofImage}
                          alt="Payment proof preview"
                          className="h-full w-full object-contain"
                        />
                      </div>
                    )}
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626]"
                    >
                      {errorMsg}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={busy || uploadingProof}
                    className="w-full h-12 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-sm"
                  >
                    {busy ? 'Submitting...' : 'Submit For Confirmation'}
                  </Button>

                  <a
                    href={`https://wa.me/2348161280254?text=${encodeURIComponent(
                      `Hello, I paid for ${activePlanModalPlan.name} - ₦${activePlanModalPlan.amountNaira.toLocaleString()}. My stall name is ${senderName || currentVendor?.brandName || 'My Stall'}. Here is my receipt.`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full h-12 rounded-xl bg-[#25D366] text-[#FFFFFF] hover:bg-[#25D366]/90 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>Send Receipt on WhatsApp</span>
                  </a>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border-2 border-[#0A0A0A] bg-[#F5F5F5] p-4 space-y-2">
                <p className="text-sm font-extrabold text-[#0A0A0A]">
                  Instant Activation via Paystack
                </p>
                <p className="text-xs text-[#333333]">
                  Pay ₦{activePlanModalPlan.amountNaira.toLocaleString()} with Debit Card, Bank
                  App, or USSD. Your {activePlanModalPlan.name} plan activates automatically on
                  success.
                </p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626]"
                >
                  {errorMsg}
                </div>
              )}

              <Button
                type="button"
                disabled={busy}
                onClick={handlePayWithPaystack}
                className="w-full h-12 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-sm"
              >
                <CreditCard className="h-4 w-4" />
                {busy
                  ? 'Opening Paystack...'
                  : `Pay with Card / Transfer (₦${activePlanModalPlan.amountNaira.toLocaleString()})`}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
