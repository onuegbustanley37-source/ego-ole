import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  ImagePlus,
  Mail,
  Megaphone,
  MessageCircle,
  Receipt,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  compressImageForStorageUpload,
  formatUploadErrorMessage,
} from '../lib/imageUpload';
import { uploadStallImageToStorage } from '../lib/supabase';
import {
  isValidNigerianPhone,
  normalizePhone,
  PHONE_VALIDATION_ERROR,
  toWhatsAppPhone,
} from '../lib/phoneAuth';

import {
  DEFAULT_ADVERT_MONTHLY_PRICE,
  EGO_OLE_ADVERT_PLANS,
} from '../types/market';
import { addDaysToYmd, getLocalYmdDate } from '../lib/utils';

export const AdvertisePage: React.FC = () => {
  const { saveAdvert, paymentSettings } = useMarket();

  const [advertiserName, setAdvertiserName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessLocation, setBusinessLocation] = useState('Awka, Anambra State');
  const [phone, setPhone] = useState('');
  const [selectedPlanMonths, setSelectedPlanMonths] = useState<number>(1);
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [bannerUploading, setBannerUploading] = useState(false);
  const [bannerStatus, setBannerStatus] = useState<string | null>(null);
  const [proofImageUrl, setProofImageUrl] = useState('');
  const [proofUploading, setProofUploading] = useState(false);
  const [proofStatus, setProofStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successRef, setSuccessRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedPlan =
    EGO_OLE_ADVERT_PLANS.find((p) => p.months === selectedPlanMonths) ||
    EGO_OLE_ADVERT_PLANS[0];
  const calculatedAmount = selectedPlan.price;
  const startDateYmd = getLocalYmdDate();
  const autoEndDateYmd = addDaysToYmd(startDateYmd, selectedPlan.days);

  const uploadAdvertImageToStorage = async (
    file: File,
    slot: 'flier' | 'proof',
    onProgress: (msg: string) => void
  ): Promise<string> => {
    onProgress('Compressing image...');
    const kind = slot === 'flier' ? 'advert' : 'product';
    const compressed = await compressImageForStorageUpload(file, kind, (pct, stage) => {
      onProgress(`${stage} ${pct}%`);
    });
    onProgress('Uploading to Supabase Storage...');
    const entityKey = (businessName || advertiserName || phone || 'advert')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 40);
    const url = await uploadStallImageToStorage(compressed.blob, `adv_${entityKey}`, slot);
    if (!url || !/^https?:\/\//i.test(url)) {
      throw new Error('Image upload did not return a public Supabase Storage URL.');
    }
    return url;
  };

  const handleBannerSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBannerUploading(true);
    setBannerStatus('Preparing flier...');
    try {
      const url = await uploadAdvertImageToStorage(file, 'flier', setBannerStatus);
      setBannerImageUrl(url);
      setBannerStatus('Banner uploaded to Storage');
    } catch (err) {
      setBannerImageUrl('');
      setBannerStatus(null);
      setError(formatUploadErrorMessage(err));
    } finally {
      setBannerUploading(false);
    }
  };

  const handleProofSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setProofUploading(true);
    setProofStatus('Preparing receipt...');
    try {
      const url = await uploadAdvertImageToStorage(file, 'proof', setProofStatus);
      setProofImageUrl(url);
      setProofStatus('Proof uploaded to Storage');
    } catch (err) {
      setProofImageUrl('');
      setProofStatus(null);
      setError(formatUploadErrorMessage(err));
    } finally {
      setProofUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFullName = advertiserName.trim();
    const cleanBusinessName = businessName.trim();
    const cleanLocation = businessLocation.trim() || 'Awka, Anambra State';
    const cleanPhone = normalizePhone(phone);
    const cleanBannerUrl = bannerImageUrl.trim();
    const cleanProofUrl = proofImageUrl.trim();

    if (!cleanFullName || !cleanBusinessName || !cleanPhone) {
      setError('Please enter your name, business name, and WhatsApp phone number.');
      return;
    }
    if (!isValidNigerianPhone(cleanPhone)) {
      setError(PHONE_VALIDATION_ERROR);
      return;
    }
    if (!cleanBannerUrl || !/^https?:\/\//i.test(cleanBannerUrl)) {
      setError('Please upload your Banner Image / Flier to Storage before submitting.');
      return;
    }
    if (!cleanProofUrl || !/^https?:\/\//i.test(cleanProofUrl)) {
      setError('Please upload your Proof of Payment screenshot/receipt to Storage before submitting.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const today = getLocalYmdDate();
      const endDate = addDaysToYmd(today, selectedPlan.days);

      const waTarget = toWhatsAppPhone(cleanPhone);
      const waLink = `https://wa.me/${waTarget}?text=Hello%20${encodeURIComponent(cleanBusinessName || cleanFullName)}`;

      const advertSubmission = {
        advertiserName: cleanFullName,
        applicantName: cleanFullName,
        businessName: cleanBusinessName,
        sponsorLocation: cleanLocation,
        sponsorDuration: selectedPlan.durationLabel,
        contactPhone: cleanPhone,
        planMonths: selectedPlan.months,
        imageUrl: cleanBannerUrl,
        proofOfPaymentUrl: cleanProofUrl,
        linkOrWhatsapp: waLink,
        position: 'hero_background' as const,
        startDate: today,
        endDate,
        status: 'pending' as const,
        monthlyPrice: DEFAULT_ADVERT_MONTHLY_PRICE,
        amountPaid: calculatedAmount,
        submittedAtMs: Date.now(),
      };

      console.log('[AdvertisePage] Submitting advert form values:', {
        full_name: cleanFullName,
        name: cleanBusinessName,
        phone: cleanPhone,
        whatsapp: waLink,
        location: cleanLocation,
        duration: selectedPlan.durationLabel,
        amount: calculatedAmount,
        status: 'pending',
        image_url: cleanBannerUrl,
        banner_url: cleanBannerUrl,
        proof_url: cleanProofUrl,
      });

      const refId = await saveAdvert(advertSubmission);

      setSuccessRef(refId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit advert application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#16A34A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
        <span className="text-[11px] font-mono font-bold text-[#6B7280] dark:text-[#AAAAAA]">
          EGO OLE - Awka, Anambra State
        </span>
      </div>

      <div className="w-full overflow-hidden rounded-2xl border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#111111] text-[#0A0A0A] dark:text-[#FFFFFF] shadow-lg">
        <div className="bg-[#0A0A0A] text-[#FFFFFF] px-5 sm:px-6 py-6 sm:py-8 border-b-2 border-[#D4AF37]">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center shrink-0">
              <Megaphone className="h-6 w-6 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#D4AF37]">
                Promote Your Business Across South East Nigeria
              </p>
              <h1 className="text-xl sm:text-3xl font-black text-[#FFFFFF] mt-0.5">
                Advertise With Us on EGO OLE
              </h1>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-8 space-y-6">
          {successRef ? (
            <div className="rounded-2xl border-2 border-[#16A34A] bg-[#0A0A0A] text-[#FFFFFF] p-6 space-y-4 text-center">
              <div className="h-12 w-12 rounded-full bg-[#16A34A] text-[#FFFFFF] flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl font-extrabold text-[#D4AF37]">
                  Advert Application Submitted!
                </h2>
                <p className="text-xs sm:text-sm text-[#CCCCCC]">
                  Reference ID:{' '}
                  <span className="font-mono text-[#4ADE80] font-bold">{successRef}</span>
                </p>
                <p className="text-xs text-[#E5E7EB] max-w-md mx-auto">
                  Your advert flier and proof of payment are waiting for Admin review and approval. Once approved, your advert goes live on the homepage Hero Digital Display.
                </p>
                <p className="text-[11px] text-[#9CA3AF]">
                  Need help? Email{' '}
                  <a
                    href="mailto:info@egooleapp.com.ng"
                    className="text-[#D4AF37] font-bold hover:underline"
                  >
                    info@egooleapp.com.ng
                  </a>
                </p>
              </div>
              <div className="pt-2 flex flex-col sm:flex-row justify-center gap-3">
                <Link
                  to="/"
                  className="inline-flex items-center justify-center h-11 px-6 rounded-xl bg-[#16A34A] text-white font-extrabold text-xs"
                >
                  Return to Homepage
                </Link>
                <a
                  href="https://wa.me/2349116586105?text=Hello%20EGO%20OLE%2C%20I%20just%20submitted%20my%20advert%20application"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#25D366] text-[#0A0A0A] text-xs font-extrabold"
                >
                  <MessageCircle className="h-4 w-4" />
                  Chat Admin on WhatsApp
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6 w-full">
              {/* Vertically Stacked Plans — Full Width, No Sideways Slide */}
              <div className="space-y-3 w-full">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    1. Choose Your Advert Duration Plan
                  </h2>
                  <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
                    Tap a plan below to select how long your Sponsored flier displays on the homepage hero.
                  </p>
                </div>

                <div className="flex flex-col gap-3.5 w-full">
                  {EGO_OLE_ADVERT_PLANS.map((plan) => {
                    const isSelected = selectedPlanMonths === plan.months;
                    const price = plan.price;
                    const isGreen = plan.accent === 'green';

                    return (
                      <div
                        key={plan.months}
                        className={`w-full rounded-xl border-2 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F9FAFB] dark:bg-[#1A1A1A] ${
                          isSelected
                            ? isGreen
                              ? 'border-[#16A34A] ring-2 ring-[#16A34A]/25'
                              : 'border-[#D4AF37] ring-2 ring-[#D4AF37]/25'
                            : 'border-[#333333]/25 dark:border-[#333333]'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={`text-sm sm:text-base font-extrabold ${
                                isGreen ? 'text-[#16A34A]' : 'text-[#D4AF37]'
                              }`}
                            >
                              {plan.title}
                            </p>
                            {plan.badge && (
                              <span className="inline-block rounded-md bg-[#16A34A] text-white text-[10px] font-black uppercase px-2 py-0.5">
                                {plan.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">
                            {plan.subtitle}
                          </p>
                          <p className="text-xl sm:text-2xl font-black font-mono text-[#0A0A0A] dark:text-[#FFFFFF]">
                            ₦{price.toLocaleString()}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedPlanMonths(plan.months)}
                          className={`w-full sm:w-44 h-11 rounded-xl text-xs sm:text-sm font-extrabold cursor-pointer shrink-0 transition-colors ${
                            isSelected
                              ? isGreen
                                ? 'bg-[#16A34A] text-white'
                                : 'bg-[#D4AF37] text-[#0A0A0A]'
                              : 'border-2 border-[#333333]/40 dark:border-[#444444] text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37]'
                          }`}
                        >
                          {isSelected
                            ? '✓ Selected'
                            : `Select ${plan.months} ${plan.months === 1 ? 'Month' : 'Months'}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Advertiser Details */}
              <div className="space-y-4 pt-2 border-t border-[#E5E7EB] dark:border-[#262626]">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  2. Business &amp; Contact Information
                </h2>

                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold block">Your Full Name *</label>
                    <input
                      required
                      value={advertiserName}
                      onChange={(e) => setAdvertiserName(e.target.value)}
                      placeholder="e.g. Chief Obinna Eze"
                      className="h-11 w-full rounded-xl border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#1A1A1A] px-3 text-sm font-medium focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold block">Business / Brand Name *</label>
                    <input
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Awka Rice Distributors"
                      className="h-11 w-full rounded-xl border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#1A1A1A] px-3 text-sm font-medium focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold block">Business Location (Town &amp; State) *</label>
                    <input
                      required
                      value={businessLocation}
                      onChange={(e) => setBusinessLocation(e.target.value)}
                      placeholder="e.g. Awka, Anambra State"
                      className="h-11 w-full rounded-xl border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#1A1A1A] px-3 text-sm font-medium focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold block">WhatsApp Phone Number *</label>
                    <input
                      required
                      type="tel"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(normalizePhone(e.target.value))}
                      placeholder="e.g. 0813 861 1234 or +234 813 861 1234"
                      className="h-11 w-full rounded-xl border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#1A1A1A] px-3 text-sm font-mono font-medium focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>
              </div>

              {/* Upload Banner Image / Flier */}
              <div className="space-y-3 pt-2 border-t border-[#E5E7EB] dark:border-[#262626]">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    3. Upload Banner Image / Flier *
                  </h2>
                  <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
                    Upload your full-bleed flier design — no need to leave space for SPONSORED. We place the Sponsored label outside above your image so nothing is covered.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border-2 border-[#D4AF37] text-xs sm:text-sm font-extrabold cursor-pointer hover:bg-[#1A1A1A]">
                    <ImagePlus className="h-4 w-4 shrink-0" />
                    <span>
                      {bannerUploading
                        ? 'Uploading Flier...'
                        : bannerImageUrl
                          ? 'Change Banner Image / Flier'
                          : 'Upload Banner Image / Flier'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.heic,.heif"
                      disabled={bannerUploading || submitting}
                      onChange={handleBannerSelect}
                      className="sr-only"
                    />
                  </label>
                  {bannerImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setBannerImageUrl('');
                        setBannerStatus(null);
                      }}
                      className="inline-flex items-center gap-1 h-11 px-3.5 rounded-xl border border-[#DC2626] text-xs font-bold text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                  {bannerStatus && (
                    <span className="text-xs font-bold text-[#16A34A]">{bannerStatus}</span>
                  )}
                </div>

                {bannerImageUrl && (
                  <div className="w-full rounded-xl overflow-hidden border-2 border-[#D4AF37] bg-[#0A0A0A]">
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#0A0A0A] border-b border-[#262626] text-[11px] font-bold text-[#FFFFFF]">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <span className="uppercase tracking-wider font-extrabold text-[#D4AF37] shrink-0">
                          SPONSORED
                        </span>
                        <span className="text-[#FFFFFF]/70 shrink-0">•</span>
                        <span className="truncate text-[#FFFFFF]">
                          {businessName.trim() || advertiserName.trim() || 'Your Business'}
                        </span>
                        <span className="text-[#FFFFFF]/70 shrink-0">•</span>
                        <span className="truncate text-[#FFFFFF]/90 font-medium">
                          {businessLocation.trim() || 'Awka, Anambra State'}
                        </span>
                      </div>
                      <span className="shrink-0 text-[10px] font-mono text-[#FFFFFF]/75">
                        {selectedPlanMonths} Mo
                      </span>
                    </div>
                    <img
                      src={bannerImageUrl}
                      alt="Advert flier preview"
                      className="w-full max-h-60 object-contain bg-[#0A0A0A]"
                    />
                  </div>
                )}
              </div>

              {/* Bank Payment + Proof of Payment Image Upload */}
              <div className="space-y-3 pt-2 border-t border-[#E5E7EB] dark:border-[#262626]">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    4. Payment &amp; Upload Proof of Payment *
                  </h2>
                  <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
                    Transfer the plan fee to the EGO OLE account below, then upload your bank receipt screenshot.
                  </p>
                </div>

                <div className="rounded-xl bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37]/60 p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
                    <Banknote className="h-3.5 w-3.5" />
                    Bank Transfer Details
                  </p>
                  <p className="text-sm font-extrabold">
                    Amount: <span className="text-[#D4AF37]">₦{calculatedAmount.toLocaleString()}</span> ({selectedPlanMonths} {selectedPlanMonths === 1 ? 'Month' : 'Months'})
                  </p>
                  <p className="text-xs text-[#E5E7EB] font-mono break-words">
                    Bank: {paymentSettings.bankName} · Account: {paymentSettings.accountNumber} · Name: {paymentSettings.accountName}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#16A34A] text-[#FFFFFF] text-xs sm:text-sm font-extrabold cursor-pointer hover:bg-[#15803D]">
                    <Upload className="h-4 w-4 shrink-0" />
                    <span>
                      {proofUploading
                        ? 'Uploading Receipt...'
                        : proofImageUrl
                          ? 'Change Proof of Payment'
                          : 'Upload Proof of Payment'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.heic,.heif"
                      disabled={proofUploading || submitting}
                      onChange={handleProofSelect}
                      className="sr-only"
                    />
                  </label>
                  {proofImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setProofImageUrl('');
                        setProofStatus(null);
                      }}
                      className="inline-flex items-center gap-1 h-11 px-3.5 rounded-xl border border-[#DC2626] text-xs font-bold text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                  {proofStatus && (
                    <span className="text-xs font-bold text-[#16A34A]">{proofStatus}</span>
                  )}
                </div>

                {proofImageUrl && (
                  <div className="w-full rounded-xl overflow-hidden border-2 border-[#16A34A] bg-[#0A0A0A]">
                    <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-[#262626] text-[11px] font-bold text-[#4ADE80]">
                      <Receipt className="h-3.5 w-3.5" />
                      Proof of Payment Preview
                    </div>
                    <img
                      src={proofImageUrl}
                      alt="Proof of payment preview"
                      className="w-full max-h-52 object-contain bg-[#0A0A0A]"
                    />
                  </div>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-500/10 border border-red-500 text-red-600 dark:text-red-400 p-3 text-xs font-bold"
                >
                  {error}
                </div>
              )}

              <div className="rounded-xl bg-[#0A0A0A] text-[#FFFFFF] p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border border-[#D4AF37]/50">
                <div>
                  <p className="text-xs text-[#9CA3AF]">
                    Total Selected Plan ({selectedPlan.durationLabel}):
                  </p>
                  <p className="text-xl font-black text-[#D4AF37]">
                    ₦{calculatedAmount.toLocaleString()}
                  </p>
                  <p className="text-[11px] font-mono text-[#CCCCCC] mt-0.5">
                    Duration: {startDateYmd} → {autoEndDateYmd} ({selectedPlan.days} days)
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={submitting || bannerUploading || proofUploading}
                  className="w-full sm:w-auto h-12 px-8 bg-gradient-to-r from-[#C9A227] to-[#16A34A] text-white font-extrabold rounded-xl cursor-pointer hover:brightness-110 transition-all disabled:opacity-50"
                >
                  {submitting ? 'Submitting Application...' : 'Submit Advert Application →'}
                </button>
              </div>

              <p className="text-[11px] text-center text-[#666666] dark:text-[#9CA3AF] flex items-center justify-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span>Questions? Contact us at</span>
                <a
                  href="mailto:info@egooleapp.com.ng"
                  className="font-bold text-[#D4AF37] hover:underline"
                >
                  info@egooleapp.com.ng
                </a>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
