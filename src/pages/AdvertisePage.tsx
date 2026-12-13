import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MessageCircle, Megaphone } from 'lucide-react';
import { useMarket } from '../context/MarketContext';

export const AdvertisePage: React.FC = () => {
  const { saveAdvert, advertMonthlyPrice } = useMarket();

  const [advertiserName, setAdvertiserName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedPlanMonths, setSelectedPlanMonths] = useState<number>(1);
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successRef, setSuccessRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const calculatedAmount = advertMonthlyPrice * selectedPlanMonths;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advertiserName.trim() || !phone.trim()) {
      setError('Please provide your name and WhatsApp phone number.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const today = new Date().toISOString().split('T')[0];
      const endDate = new Date(Date.now() + selectedPlanMonths * 30 * 24 * 3600 * 1000)
        .toISOString()
        .split('T')[0];

      const refId = await saveAdvert({
        advertiserName: `${businessName.trim() || advertiserName.trim()} (${selectedPlanMonths} Mo)`,
        imageUrl: imageUrl.trim() || '/src/assets/images/stall_foodstuff_grains_1796057905689.jpg',
        linkOrWhatsapp: `https://wa.me/234${phone.replace(/\D/g, '').slice(-10)}?text=Hello%20${encodeURIComponent(advertiserName)}`,
        position: 'hero_background',
        startDate: today,
        endDate,
        status: 'pending',
        monthlyPrice: advertMonthlyPrice,
        amountPaid: calculatedAmount,
      });

      setSuccessRef(refId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit advert application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#16A34A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
        <span className="text-[11px] font-mono font-bold text-[#6B7280]">
          EGO OLE - Awka, Anambra State
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#111111] text-[#0A0A0A] dark:text-[#FFFFFF] shadow-lg">
        <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-8 border-b-2 border-[#D4AF37]">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center shrink-0">
              <Megaphone className="h-6 w-6 text-[#D4AF37]" />
            </div>
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#D4AF37]">
                Promote Your Business Across South East Nigeria
              </p>
              <h1 className="text-2xl sm:text-3xl font-black text-[#FFFFFF] mt-0.5">
                Advertise With Us on EGO OLE
              </h1>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {successRef ? (
            <div className="rounded-2xl border-2 border-[#16A34A] bg-[#0A0A0A] text-[#FFFFFF] p-6 space-y-4 text-center">
              <div className="h-12 w-12 rounded-full bg-[#16A34A] text-[#FFFFFF] flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-[#D4AF37]">
                  Advert Application Received!
                </h2>
                <p className="text-xs sm:text-sm text-[#CCCCCC]">
                  Reference ID: <span className="font-mono text-[#4ADE80] font-bold">{successRef}</span>
                </p>
                <p className="text-xs text-[#9CA3AF] max-w-md mx-auto mt-2">
                  Our partnerships desk will verify your payment and activate your banner across EGO OLE homepage within 2 hours.
                </p>
              </div>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  to="/"
                  className="inline-flex items-center justify-center h-10 px-6 rounded-lg bg-[#16A34A] text-white font-extrabold text-xs"
                >
                  Return to Homepage
                </Link>
                <a
                  href="https://wa.me/2349116586105?text=Hello%20EGO%20OLE%2C%20I%20just%20submitted%20my%20advert%20application"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#25D366] text-[#0A0A0A] text-xs font-extrabold"
                >
                  <MessageCircle className="h-4 w-4" />
                  Chat Admin on WhatsApp
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border-2 border-[#D4AF37]/50 p-4 text-center space-y-2 bg-[#F9FAFB] dark:bg-[#1A1A1A]">
                  <p className="text-xs font-extrabold text-[#D4AF37]">1 Month Plan</p>
                  <p className="text-xl font-black">₦{advertMonthlyPrice.toLocaleString()}</p>
                  <p className="text-[11px] text-[#666666]">Standard Placement</p>
                  <button
                    type="button"
                    onClick={() => setSelectedPlanMonths(1)}
                    className={`w-full h-9 rounded-lg text-xs font-bold cursor-pointer ${
                      selectedPlanMonths === 1
                        ? 'bg-[#D4AF37] text-[#0A0A0A]'
                        : 'border border-[#333333] hover:border-[#D4AF37]'
                    }`}
                  >
                    {selectedPlanMonths === 1 ? 'Selected' : 'Select 1 Month'}
                  </button>
                </div>
                <div className="rounded-xl border-2 border-[#16A34A] p-4 text-center space-y-2 bg-[#F9FAFB] dark:bg-[#1A1A1A] relative">
                  <span className="absolute -top-2.5 right-3 bg-[#16A34A] text-white text-[9px] font-black uppercase px-2 py-0.5 rounded-full">
                    Best Value
                  </span>
                  <p className="text-xs font-extrabold text-[#16A34A]">2 Months Plan</p>
                  <p className="text-xl font-black">₦{(advertMonthlyPrice * 2).toLocaleString()}</p>
                  <p className="text-[11px] text-[#666666]">Priority Rotating Hero</p>
                  <button
                    type="button"
                    onClick={() => setSelectedPlanMonths(2)}
                    className={`w-full h-9 rounded-lg text-xs font-bold cursor-pointer ${
                      selectedPlanMonths === 2
                        ? 'bg-[#16A34A] text-white'
                        : 'border border-[#333333] hover:border-[#16A34A]'
                    }`}
                  >
                    {selectedPlanMonths === 2 ? 'Selected' : 'Select 2 Months'}
                  </button>
                </div>
                <div className="rounded-xl border-2 border-[#D4AF37]/50 p-4 text-center space-y-2 bg-[#F9FAFB] dark:bg-[#1A1A1A]">
                  <p className="text-xs font-extrabold text-[#D4AF37]">3 Months Plan</p>
                  <p className="text-xl font-black">₦{(advertMonthlyPrice * 3).toLocaleString()}</p>
                  <p className="text-[11px] text-[#666666]">Featured Partner Status</p>
                  <button
                    type="button"
                    onClick={() => setSelectedPlanMonths(3)}
                    className={`w-full h-9 rounded-lg text-xs font-bold cursor-pointer ${
                      selectedPlanMonths === 3
                        ? 'bg-[#D4AF37] text-[#0A0A0A]'
                        : 'border border-[#333333] hover:border-[#D4AF37]'
                    }`}
                  >
                    {selectedPlanMonths === 3 ? 'Selected' : 'Select 3 Months'}
                  </button>
                </div>
              </div>

              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold">Your Full Name *</label>
                    <input
                      required
                      value={advertiserName}
                      onChange={(e) => setAdvertiserName(e.target.value)}
                      placeholder="e.g. Chief Obinna Eze"
                      className="h-11 w-full rounded-xl border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#1A1A1A] px-3 text-sm font-medium focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold">Business / Brand Name *</label>
                    <input
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Awka Rice Distributors Ltd"
                      className="h-11 w-full rounded-xl border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#1A1A1A] px-3 text-sm font-medium focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold">WhatsApp Phone Number *</label>
                    <input
                      required
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. 0803 123 4567"
                      className="h-11 w-full rounded-xl border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#1A1A1A] px-3 text-sm font-mono font-medium focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold">Banner Image URL (Optional)</label>
                    <input
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://... (leave blank for default banner)"
                      className="h-11 w-full rounded-xl border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#1A1A1A] px-3 text-sm font-medium focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>
              </div>

              {error && (
                <div role="alert" className="rounded-lg bg-red-500/10 border border-red-500 text-red-600 dark:text-red-400 p-3 text-xs font-bold">
                  {error}
                </div>
              )}

              <div className="rounded-xl bg-[#0A0A0A] text-[#FFFFFF] p-4 flex flex-col sm:flex-row items-center justify-between gap-4 border border-[#D4AF37]/50">
                <div>
                  <p className="text-xs text-[#9CA3AF]">Total Selected Plan ({selectedPlanMonths} {selectedPlanMonths === 1 ? 'Month' : 'Months'}):</p>
                  <p className="text-xl font-black text-[#D4AF37]">₦{calculatedAmount.toLocaleString()}</p>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto h-12 px-8 bg-gradient-to-r from-[#C9A227] to-[#16A34A] text-white font-extrabold rounded-xl cursor-pointer hover:brightness-110 transition-all"
                >
                  {submitting ? 'Submitting Application...' : 'Submit Advert Application →'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
