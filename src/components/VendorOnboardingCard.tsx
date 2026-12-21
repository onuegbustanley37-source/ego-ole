import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ImagePlus,
  Lock,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  Store,
  Trash2,
  User,
} from 'lucide-react';
import { ITEM_CATEGORIES, resolveMarketCity, SE_CITIES, SE_CITY_STATE_MAP, SE_STATES } from '../data/igboMarkets';
import { SubmitVendorOnboardingResult, useMarket } from '../context/MarketContext';
import {
  compressImageForStorageUpload,
  formatUploadErrorMessage,
} from '../lib/imageUpload';
import { BUYER_CANNOT_CHANGE_PICTURE_MSG, isPureBuyerSession } from '../lib/picturePermissions';
import { uploadStallImageToStorage } from '../lib/supabase';
import { cleanDigits, isValidPin } from '../lib/phoneAuth';
import {
  ItemCategory,
  SECity,
  SEState,
  VENDOR_WHATSAPP_ONBOARDING_URL,
} from '../types/market';
import { BrandLogo } from './BrandLogo';
import { ImageCropModal } from './ImageCropModal';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { VendorPricingSection } from './VendorPricingSection';

interface VendorOnboardingCardProps {
  compact?: boolean;
}

type FormStep = 1 | 2 | 3 | 4;

const STEP_LABELS: Array<{ step: FormStep; shortLabel: string }> = [
  { step: 1, shortLabel: 'Name & Phone' },
  { step: 2, shortLabel: 'City & Market' },
  { step: 3, shortLabel: 'Stall & Items' },
  { step: 4, shortLabel: 'Stall Photo' },
];

const QUICK_CATEGORY_CHIPS: ItemCategory[] = ITEM_CATEGORIES.slice(0, 10);

export const VendorOnboardingCard: React.FC<VendorOnboardingCardProps> = ({
  compact = false,
}) => {
  const {
    currentVendor,
    currentBuyer,
    activeActorId,
    isAdmin,
    markets,
    selectedCity,
    selectedState,
    submitVendorOnboardingRequest,
  } = useMarket();

  const isPureBuyer = isPureBuyerSession({
    isAdmin,
    currentVendor,
    currentBuyer,
    activeActorId,
  });

  const STATE_DEFAULT_CITY: Record<SEState, SECity> = {
    Anambra: 'Awka',
    Enugu: 'Enugu',
    Imo: 'Owerri',
    Abia: 'Aba',
    Ebonyi: 'Abakaliki',
  };

  const initialState: SEState =
    selectedState !== 'All' && SE_STATES.includes(selectedState as SEState)
      ? (selectedState as SEState)
      : selectedCity !== 'All SE' && SE_CITY_STATE_MAP[selectedCity as SECity]
        ? SE_CITY_STATE_MAP[selectedCity as SECity].state
        : 'Anambra';

  const initialCity: SECity =
    selectedCity !== 'All SE' && SE_CITIES.includes(selectedCity as SECity)
      ? (selectedCity as SECity)
      : STATE_DEFAULT_CITY[initialState];

  const location = useLocation();
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    if (location.hash === '#become-a-vendor') {
      setFormOpen(true);
      const timer = window.setTimeout(() => {
        document.getElementById('become-a-vendor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [location.hash]);
  const [step, setStep] = useState<FormStep>(1);

  // Step 1: Full Name + Phone (+ optional PIN)
  const [name, setName] = useState(
    currentVendor?.brandName && !currentVendor.brandName.startsWith('Vendor ')
      ? currentVendor.brandName
      : ''
  );
  const [phone, setPhone] = useState(currentVendor?.phone || '');
  const [pin, setPin] = useState('');

  // Step 2: State + City + Market
  const [vendorState, setVendorState] = useState<SEState>(initialState);
  const [city, setCity] = useState<SECity>(initialCity);
  const [marketId, setMarketId] = useState<string>('');
  const [unlistedMarketName, setUnlistedMarketName] = useState('');

  // Step 3: Stall Name + What You Sell
  const [stallName, setStallName] = useState('');
  const [whatTheySell, setWhatTheySell] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<ItemCategory[]>(['Foodstuff']);

  // Step 4: Upload Stall Picture
  const [stallImage, setStallImage] = useState('');
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [processingImg, setProcessingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<SubmitVendorOnboardingResult | null>(null);

  const cityMarkets = useMemo(
    () =>
      markets
        .filter((m) => m.status === 'active' && resolveMarketCity(m) === city)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [markets, city]
  );

  // Keep a valid default market selected when city changes
  useEffect(() => {
    if (marketId === '__unlisted__') return;
    if (cityMarkets.length > 0 && !cityMarkets.some((m) => m.id === marketId)) {
      setMarketId(cityMarkets[0].id);
    } else if (cityMarkets.length === 0) {
      setMarketId('__unlisted__');
    }
  }, [cityMarkets, marketId]);

  const selectedMarketObj = useMemo(
    () => cityMarkets.find((m) => m.id === marketId),
    [cityMarkets, marketId]
  );

  const isExpanded = formOpen || Boolean(submittedResult);

  const handleOpenForm = () => {
    setError(null);
    if (submittedResult) {
      setSubmittedResult(null);
      setStep(1);
      setFormOpen(true);
      return;
    }
    setFormOpen((prev) => !prev);
  };

  const validateStep = (targetStep: FormStep): boolean => {
    setError(null);
    if (targetStep === 1) {
      if (name.trim().length < 2) {
        setError('Please enter your Full Name (at least 2 characters).');
        return false;
      }
      if (cleanDigits(phone).length < 10) {
        setError('Please enter a valid 10+ digit Phone Number.');
        return false;
      }
      if (pin.trim() && !isValidPin(pin)) {
        setError('Stall PIN must be 4 digits (or leave blank to use last 4 digits of phone).');
        return false;
      }
    } else if (targetStep === 2) {
      if (!city) {
        setError('Please select your City.');
        return false;
      }
      if (marketId === '__unlisted__') {
        if (unlistedMarketName.trim().length < 2) {
          setError('Please enter your Market name.');
          return false;
        }
      } else if (!marketId && cityMarkets.length === 0) {
        setError('Please select your Market.');
        return false;
      }
    } else if (targetStep === 3) {
      if (stallName.trim().length < 2) {
        setError('Please enter your Stall / Brand Name (at least 2 characters).');
        return false;
      }
      if (stallName.includes('@')) {
        setError('Stall / Brand Name cannot be an email address.');
        return false;
      }
      if (whatTheySell.trim().length < 2) {
        setError('Please tell us what you sell (e.g. Yam, Tomatoes, Garri).');
        return false;
      }
    }
    return true;
  };

  const handleNextStep = () => {
    if (!validateStep(step)) return;
    setStep((prev) => (prev < 4 ? ((prev + 1) as FormStep) : prev));
  };

  const handlePrevStep = () => {
    setError(null);
    setStep((prev) => (prev > 1 ? ((prev - 1) as FormStep) : prev));
  };

  const toggleCategory = (cat: ItemCategory) => {
    setSelectedCategories((prev) => {
      if (prev.includes(cat)) {
        return prev.length > 1 ? prev.filter((c) => c !== cat) : prev;
      }
      return [...prev, cat].slice(0, 6);
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (isPureBuyer) {
      setError(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      return;
    }
    if (!file) return;
    setError(null);
    setPendingCropFile(file);
    setCropModalOpen(true);
  };

  const handleCropComplete = async (croppedFile: File) => {
    setCropModalOpen(false);
    setPendingCropFile(null);
    if (isPureBuyer) {
      setError(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      return;
    }
    setProcessingImg(true);
    setError(null);
    try {
      const compressed = await compressImageForStorageUpload(croppedFile, 'stall-cover');
      const entityKey = (stallName || phone || name || 'onboarding').trim();
      const publicUrl = await uploadStallImageToStorage(compressed.blob, entityKey, 'cover');
      setStallImage(publicUrl);
    } catch (err) {
      setError(formatUploadErrorMessage(err));
    } finally {
      setProcessingImg(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(1)) {
      setStep(1);
      return;
    }
    if (!validateStep(2)) {
      setStep(2);
      return;
    }
    if (!validateStep(3)) {
      setStep(3);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await submitVendorOnboardingRequest({
        name: name.trim(),
        phone: cleanDigits(phone),
        pin: pin.trim() || undefined,
        city,
        state: vendorState,
        marketId: marketId !== '__unlisted__' ? selectedMarketObj?.id || marketId : '__unlisted__',
        marketName:
          marketId === '__unlisted__'
            ? unlistedMarketName.trim()
            : selectedMarketObj?.name || '',
        unlistedMarketName: marketId === '__unlisted__' ? unlistedMarketName.trim() : undefined,
        stallName: stallName.trim(),
        whatTheySell: whatTheySell.trim(),
        categories: selectedCategories,
        stallImage: stallImage || undefined,
      });
      setSubmittedResult(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to submit vendor application. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="become-a-vendor"
      className={compact ? 'mx-auto max-w-lg px-4 sm:px-6' : 'mx-auto max-w-7xl px-4 sm:px-6'}
    >
      {/* Hidden Gallery / Camera file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="sr-only"
        onChange={handleFileChange}
      />

      <ImageCropModal
        isOpen={cropModalOpen}
        file={pendingCropFile}
        title="Crop Your Stall Picture"
        initialAspect="4:3"
        onCancel={() => {
          setCropModalOpen(false);
          setPendingCropFile(null);
        }}
        onCropped={(file) => void handleCropComplete(file)}
      />

      <div className="rounded-2xl border-2 border-[#D4AF37] bg-[#FFFFFF] text-[#0A0A0A] overflow-hidden shadow-md">
        {/* Compact Black #0A0A0A Header: ONLY ONE Main Apply Button + Small Grey Help Link Below */}
        <div
          className={`bg-[#0A0A0A] text-[#FFFFFF] ${isExpanded ? 'border-b-2 border-[#D4AF37]' : ''} ${
            compact
              ? 'p-5 space-y-4'
              : 'p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <BrandLogo sizeClass="h-12 w-12 shrink-0" />
            <div className="min-w-0 space-y-1">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[#D4AF37] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#0A0A0A]">
                <Store className="h-3.5 w-3.5" />
                Vendor Onboarding
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#FFFFFF]">
                Become a Vendor on EGO OLE
              </h2>
              <p className="text-xs sm:text-sm text-[#CCCCCC]">
                Open your market stall inside the app in under 2 minutes across South East Nigeria.
              </p>
            </div>
          </div>

          <div
            className={
              compact
                ? 'flex flex-col items-stretch gap-2'
                : 'flex flex-col items-stretch sm:items-end gap-2 shrink-0'
            }
          >
            {/* SINGLE PRIMARY APPLY CTA BUTTON */}
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={handleOpenForm}
              data-testid="vendor-apply-main-btn"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#C9A227] to-[#16A34A] hover:brightness-110 active:scale-[0.99] text-[#FFFFFF] text-sm sm:text-base font-extrabold transition-all shadow-lg cursor-pointer"
            >
              <span>APPLY NOW - Open My Stall →</span>
            </button>

            {/* Small Grey Help Text Link Below (NOT a button) */}
            <p className="text-xs text-[#9CA3AF] text-center sm:text-right flex items-center justify-center sm:justify-end gap-1.5">
              <span>Need help to apply?</span>
              <a
                href={VENDOR_WHATSAPP_ONBOARDING_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#9CA3AF] hover:text-[#25D366] underline underline-offset-2 transition-colors"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                <span>Chat with us on WhatsApp</span>
              </a>
            </p>
          </div>
        </div>

        {/* Expandable Inside-App Multi-Step Form */}
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
            isExpanded
              ? 'grid-rows-[1fr] opacity-100 visible'
              : 'grid-rows-[0fr] opacity-0 invisible pointer-events-none'
          }`}
          aria-hidden={!isExpanded}
        >
          <div className="min-h-0 overflow-hidden">
            <div className={compact ? 'p-5 bg-[#FFFFFF] text-[#0A0A0A]' : 'p-5 sm:p-7 bg-[#FFFFFF] text-[#0A0A0A]'}>
              {submittedResult ? (
                <div
                  data-testid="vendor-request-confirmation"
                  className="rounded-xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="h-10 w-10 rounded-full bg-[#16A34A] text-[#FFFFFF] flex items-center justify-center shrink-0">
                        <CheckCircle2 className="h-6 w-6" />
                      </span>
                      <div className="space-y-1">
                        <p className="text-base sm:text-xl font-extrabold text-[#D4AF37]">
                          Application Sent ✅ We go review in 24hrs
                        </p>
                        <p className="text-xs sm:text-sm text-[#F5F5F5]/90">
                          Your Vendor Account and Stall{' '}
                          <span className="font-bold text-[#FFFFFF]">
                            ({submittedResult.stall.stallName} — {submittedResult.stall.marketName})
                          </span>{' '}
                          have been created and added under{' '}
                          <span className="font-bold text-[#D4AF37]">My Stall</span> in your Profile.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border border-[#333333] bg-[#141414] p-3.5 text-xs">
                    <div>
                      <span className="text-[#9CA3AF] block">Stall Name</span>
                      <span className="font-extrabold text-[#FFFFFF]">{submittedResult.stall.stallName}</span>
                    </div>
                    <div>
                      <span className="text-[#9CA3AF] block">Market &amp; State</span>
                      <span className="font-extrabold text-[#FFFFFF]">
                        {submittedResult.stall.marketName} ({submittedResult.stall.state})
                      </span>
                    </div>
                    <div>
                      <span className="text-[#9CA3AF] block">Vendor Login Phone &amp; PIN</span>
                      <span className="font-mono font-extrabold text-[#D4AF37]">
                        {submittedResult.vendor.phone} · PIN: {submittedResult.pinUsed}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button
                      asChild
                      className="min-h-[46px] bg-gradient-to-r from-[#C9A227] to-[#16A34A] hover:brightness-110 text-[#FFFFFF] font-extrabold px-6"
                    >
                      <Link to="/vendor/dashboard">
                        <Store className="h-4 w-4" />
                        Go to My Stall
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      className="min-h-[46px] border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] font-extrabold px-5"
                    >
                      <Link to="/profile">
                        View My Stall in Profile
                      </Link>
                    </Button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmittedResult(null);
                        setFormOpen(false);
                      }}
                      className="text-xs font-bold text-[#9CA3AF] hover:text-[#FFFFFF] underline underline-offset-2 ml-auto cursor-pointer"
                    >
                      Close
                    </button>
                  </div>

                  <p className="text-xs text-[#9CA3AF] flex items-center gap-1.5 pt-1">
                    <span>Need help?</span>
                    <a
                      href={VENDOR_WHATSAPP_ONBOARDING_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#9CA3AF] hover:text-[#25D366] underline underline-offset-2"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                      <span>Chat with us on WhatsApp</span>
                    </a>
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  {/* Top Bar & 4-Step Progress */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-[#0A0A0A]">
                        Open Your Stall on EGO OLE — Step {step} of 4
                      </h3>
                      <p className="text-xs text-[#555555]">
                        Complete inside the app. Your Vendor Account is created immediately on submit.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormOpen(false)}
                      className="text-xs font-bold text-[#555555] hover:text-[#0A0A0A] underline underline-offset-2 cursor-pointer"
                    >
                      Hide form
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {STEP_LABELS.map((item) => {
                      const active = step === item.step;
                      const done = step > item.step;
                      return (
                        <button
                          key={item.step}
                          type="button"
                          onClick={() => {
                            if (done) {
                              setError(null);
                              setStep(item.step);
                            }
                          }}
                          className={`rounded-lg border px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                            active
                              ? 'border-[#C9A227] bg-[#C9A227]/10 text-[#0A0A0A]'
                              : done
                                ? 'border-[#16A34A] bg-[#16A34A]/10 text-[#14532D] cursor-pointer'
                                : 'border-[#E5E5E5] bg-[#F8F8F8] text-[#777777] cursor-default'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[11px] font-extrabold">
                              STEP {item.step}
                            </span>
                            {done && <Check className="h-3.5 w-3.5 text-[#16A34A]" />}
                          </div>
                          <span className="block truncate">{item.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* STEP 1: Full Name + Phone (+ optional PIN) */}
                  {step === 1 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-[#D4AF37]" />
                          1. Full Name *
                        </label>
                        <Input
                          required
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="e.g. Chinedu Okafor"
                          className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-[#D4AF37]" />
                          Phone Number *
                        </label>
                        <Input
                          required
                          type="tel"
                          inputMode="tel"
                          maxLength={15}
                          value={phone}
                          onChange={(e) => {
                            setPhone(cleanDigits(e.target.value).slice(0, 15));
                            if (error) setError(null);
                          }}
                          placeholder="e.g. 0803 123 4567"
                          className="h-11 font-mono bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Lock className="h-3.5 w-3.5 text-[#D4AF37]" />
                          4-Digit Stall PIN (Optional)
                        </label>
                        <Input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={pin}
                          onChange={(e) => {
                            setPin(cleanDigits(e.target.value).slice(0, 4));
                            if (error) setError(null);
                          }}
                          placeholder="Blank = last 4 phone digits"
                          className="h-11 font-mono bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>
                  )}

                  {/* STEP 2: Choose State + City + Market */}
                  {step === 2 && (
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
                          2. Choose Your State (South East Nigeria) *
                        </label>
                        <select
                          aria-label="Vendor State"
                          value={vendorState}
                          onChange={(e) => {
                            const st = e.target.value as SEState;
                            setVendorState(st);
                            if (SE_CITY_STATE_MAP[city]?.state !== st) {
                              setCity(STATE_DEFAULT_CITY[st]);
                            }
                            setError(null);
                          }}
                          className="h-11 w-full rounded-lg border-2 border-[#333333]/25 bg-[#FFFFFF] px-3 text-sm font-bold text-[#0A0A0A] focus:border-[#D4AF37] focus:outline-none"
                        >
                          {SE_STATES.map((st) => (
                            <option key={st} value={st}>
                              {st} State
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
                          Choose Your City / Hub *
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {SE_CITIES.map((c) => {
                            const active = city === c;
                            return (
                              <button
                                key={c}
                                type="button"
                                onClick={() => {
                                  setCity(c);
                                  const cityState = SE_CITY_STATE_MAP[c]?.state;
                                  if (cityState) setVendorState(cityState);
                                  setError(null);
                                }}
                                className={`h-10 rounded-lg border-2 text-xs font-extrabold transition-colors cursor-pointer ${
                                  active
                                    ? 'border-[#0A0A0A] bg-[#D4AF37] text-[#0A0A0A]'
                                    : 'border-[#E5E5E5] bg-[#FFFFFF] text-[#0A0A0A] hover:border-[#D4AF37]'
                                }`}
                              >
                                {c}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Store className="h-3.5 w-3.5 text-[#D4AF37]" />
                          Choose Market in {city} *
                        </label>
                        <select
                          value={marketId}
                          onChange={(e) => {
                            setMarketId(e.target.value);
                            if (error) setError(null);
                          }}
                          className="h-11 w-full rounded-lg border-2 border-[#333333]/25 bg-[#FFFFFF] px-3 text-sm font-bold text-[#0A0A0A] focus:border-[#D4AF37] focus:outline-none"
                        >
                          {cityMarkets.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.isDaily ? 'EVERYDAY' : m.marketDay})
                            </option>
                          ))}
                          <option value="__unlisted__">My Market is Not Listed (Type Below)</option>
                        </select>
                      </div>

                      {marketId === '__unlisted__' && (
                        <div className="space-y-1.5">
                          <label className="text-xs font-extrabold text-[#0A0A0A]">
                            Type Your Market Name in {city} *
                          </label>
                          <Input
                            value={unlistedMarketName}
                            onChange={(e) => {
                              setUnlistedMarketName(e.target.value);
                              if (error) setError(null);
                            }}
                            placeholder={`e.g. New Artisan Market, ${city}`}
                            className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* STEP 3: Stall Name + What You Sell */}
                  {step === 3 && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                            <Store className="h-3.5 w-3.5 text-[#D4AF37]" />
                            3. Stall / Brand Name *
                          </label>
                          <Input
                            required
                            value={stallName}
                            onChange={(e) => {
                              setStallName(e.target.value);
                              if (error) setError(null);
                            }}
                            placeholder="e.g. Glory's Fresh Smoothie"
                            className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                          />
                          <p className="text-[11px] text-[#555555]">
                            Shown publicly to buyers &amp; in push notifications (do not enter your personal name).
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                            <Package className="h-3.5 w-3.5 text-[#D4AF37]" />
                            What You Sell *
                          </label>
                          <Input
                            required
                            value={whatTheySell}
                            onChange={(e) => {
                              setWhatTheySell(e.target.value);
                              if (error) setError(null);
                            }}
                            placeholder="e.g. Yam, Garri, Tomatoes, Onions, Palm Oil"
                            className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-xs font-extrabold text-[#0A0A0A]">
                          Select Main Categories (Optional):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_CATEGORY_CHIPS.map((cat) => {
                            const selected = selectedCategories.includes(cat);
                            return (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => toggleCategory(cat)}
                                className={`h-8 px-3 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-[#0A0A0A] bg-[#0A0A0A] text-[#D4AF37]'
                                    : 'border-[#E5E5E5] bg-[#F5F5F5] text-[#333333] hover:border-[#D4AF37]'
                                }`}
                              >
                                {cat}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* STEP 4: Upload Stall Picture + Submit */}
                  {step === 4 && (
                    <div className="space-y-4">
                      {isPureBuyer && (
                        <div
                          role="alert"
                          className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-extrabold text-[#DC2626] flex items-center gap-2"
                        >
                          <Lock className="h-4 w-4 shrink-0" />
                          <span>
                            {BUYER_CANNOT_CHANGE_PICTURE_MSG} Sign out of Buyer or enter your Seller account first to upload a stall picture.
                          </span>
                        </div>
                      )}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                            <Camera className="h-4 w-4 text-[#D4AF37]" />
                            4. Upload Stall Picture (Gallery or Camera)
                          </p>
                          <p className="text-xs text-[#555555]">
                            Show buyers your stall or goods. You can also change this anytime inside My Stall.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                        <div className="sm:col-span-5">
                          <div className="aspect-[4/3] w-full rounded-xl border-2 border-dashed border-[#D4AF37] bg-[#F5F5F5] overflow-hidden flex items-center justify-center">
                            {stallImage ? (
                              <img
                                src={stallImage}
                                alt={stallName || 'Stall preview'}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="text-center p-4 space-y-1.5">
                                <Store className="h-8 w-8 mx-auto text-[#D4AF37]" />
                                <p className="text-xs font-bold text-[#333333]">
                                  No Stall Picture Selected Yet
                                </p>
                                <p className="text-[11px] text-[#666666]">
                                  Optional — tap button to pick &amp; crop photo
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="sm:col-span-7 space-y-3">
                          <div className="rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] p-3.5 text-xs space-y-1">
                            <p className="font-extrabold text-[#0A0A0A]">{stallName || 'Your Stall'}</p>
                            <p className="text-[#444444]">
                              Owner: <span className="font-bold">{name}</span> ({phone})
                            </p>
                            <p className="text-[#444444]">
                              Location:{' '}
                              <span className="font-bold">
                                {marketId === '__unlisted__'
                                  ? unlistedMarketName
                                  : selectedMarketObj?.name || ''}{' '}
                                · {city}
                              </span>
                            </p>
                            <p className="text-[#444444]">
                              Items: <span className="font-bold">{whatTheySell}</span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={isPureBuyer || processingImg || submitting}
                              onClick={() => fileInputRef.current?.click()}
                              className="h-11 px-4 border-2 border-[#0A0A0A] text-[#0A0A0A] font-extrabold"
                            >
                              {stallImage ? (
                                <>
                                  <RefreshCw className="h-4 w-4" />
                                  <span>{processingImg ? 'Processing...' : 'Change Stall Picture'}</span>
                                </>
                              ) : (
                                <>
                                  <ImagePlus className="h-4 w-4" />
                                  <span>{processingImg ? 'Processing...' : 'Upload Stall Picture'}</span>
                                </>
                              )}
                            </Button>
                            {stallImage && (
                              <button
                                type="button"
                                onClick={() => setStallImage('')}
                                className="inline-flex items-center gap-1 h-11 px-3 rounded-lg border border-[#DC2626] text-xs font-bold text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#DC2626]"
                    >
                      {error}
                    </div>
                  )}

                  {/* Step Navigation & Submit */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E5E5]">
                    {step > 1 ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handlePrevStep}
                        disabled={submitting}
                        className="min-h-[44px] px-4 font-bold"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        Back
                      </Button>
                    ) : (
                      <span className="text-xs text-[#666666]">Step 1 of 4</span>
                    )}

                    {step < 4 ? (
                      <Button
                        type="button"
                        onClick={handleNextStep}
                        className="min-h-[46px] px-6 bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#0A0A0A]/90 font-extrabold text-sm rounded-xl ml-auto"
                      >
                        Next Step
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button
                        type="submit"
                        disabled={submitting || processingImg}
                        className="min-h-[48px] px-7 bg-gradient-to-r from-[#C9A227] to-[#16A34A] hover:brightness-110 text-[#FFFFFF] font-extrabold text-sm sm:text-base rounded-xl ml-auto"
                      >
                        {submitting ? 'Creating Your Stall...' : 'Submit Application'}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </form>
              )}

              <div className="pt-4 mt-4 border-t border-[#E5E5E5]">
                <VendorPricingSection collapsible />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
