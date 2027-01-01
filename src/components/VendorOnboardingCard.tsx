import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  ImagePlus,
  Landmark,
  Lock,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  Store,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  getMarketsForStateAndLga,
  getTownsForStateAndLga,
  ITEM_CATEGORIES,
  SE_CITY_STATE_MAP,
  SE_STATES,
  SE_STATES_IN_ORDER,
  STATE_LGAS,
} from '../data/igboMarkets';
import { SubmitVendorOnboardingResult, useMarket } from '../context/MarketContext';
import { cleanAccountDigits, isOwnerSafePayAccount, NIGERIAN_BANKS } from '../lib/bankUtils';
import {
  compressImageForStorageUpload,
  formatUploadErrorMessage,
} from '../lib/imageUpload';
import { BUYER_CANNOT_CHANGE_PICTURE_MSG, isPureBuyerSession } from '../lib/picturePermissions';
import { uploadStallImageToStorage } from '../lib/supabase';
import {
  cleanDigits,
  isValidNigerianPhone,
  isValidPin,
  normalizePhone,
  PHONE_VALIDATION_ERROR,
} from '../lib/phoneAuth';
import { formatNaira, getLocalYmdDate } from '../lib/utils';
import {
  DEFAULT_GRACE_PERIOD_DAYS,
  getPlanFromCatalog,
  PLAN_REQUIRED_ERROR,
} from '../lib/vendorPlans';
import {
  ItemCategory,
  SECity,
  SEState,
  VENDOR_WHATSAPP_ONBOARDING_URL,
} from '../types/market';
import { BrandLogo } from './BrandLogo';
import { CropResultMeta, ImageCropModal } from './ImageCropModal';
import { attachCoverCropToUrl } from './MarketImage';
import {
  EMPTY_SOUTH_EAST_DELIVERY_VALUE,
  SouthEastDeliveryFields,
  SouthEastDeliveryFormValue,
} from './SouthEastDeliveryFields';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface VendorOnboardingCardProps {
  compact?: boolean;
  dense?: boolean;
  mode?: 'vendor' | 'admin';
  defaultOpen?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideIntroHeader?: boolean;
  onAdminComplete?: (result: SubmitVendorOnboardingResult) => void;
  onCancel?: () => void;
  collectedByAdminName?: string;
}

type FormStep = 1 | 2 | 3 | 4;
type AdminPlanPaymentStatus =
  | 'free_trial'
  | 'paid_cash'
  | 'paid_transfer'
  | 'paid_paystack'
  | 'not_paid_yet';

const STEP_LABELS: Array<{ step: FormStep; shortLabel: string }> = [
  { step: 1, shortLabel: 'Name & Phone' },
  { step: 2, shortLabel: 'State, LGA & Market' },
  { step: 3, shortLabel: 'Store & Delivery' },
  { step: 4, shortLabel: 'Photo, Plan & Review' },
];

const QUICK_CATEGORY_CHIPS: ItemCategory[] = ITEM_CATEGORIES;

export const VendorOnboardingCard: React.FC<VendorOnboardingCardProps> = ({
  compact = false,
  dense = false,
  mode = 'vendor',
  defaultOpen = false,
  isOpen,
  onOpenChange,
  hideIntroHeader = false,
  onAdminComplete,
  onCancel,
  collectedByAdminName,
}) => {
  const isAdminMode = mode === 'admin';
  const {
    currentVendor,
    currentBuyer,
    activeActorId,
    isAdmin,
    isAppOwner,
    markets,
    stalls,
    vendors,
    vendorPlanDefinitions,
    paymentSettings,
    selectedCity,
    selectedState,
    submitVendorOnboardingRequest,
  } = useMarket();

  const isPureBuyer = !isAdminMode && isPureBuyerSession({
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

  const initialLga: string = STATE_LGAS[initialState]?.[0] || 'Awka South';

  const location = useLocation();
  const isControlledOpen = typeof isOpen === 'boolean';
  const [internalFormOpen, setInternalFormOpen] = useState(Boolean(defaultOpen || isAdminMode));
  const formOpen = isControlledOpen ? Boolean(isOpen) : internalFormOpen;

  const setFormOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(formOpen) : next;
    if (!isControlledOpen) {
      setInternalFormOpen(resolved);
    }
    onOpenChange?.(resolved);
  };

  useEffect(() => {
    if (isAdminMode) return undefined;
    if (location.hash === '#become-a-vendor') {
      if (!isControlledOpen) {
        setInternalFormOpen(true);
      }
      onOpenChange?.(true);
      const timer = window.setTimeout(() => {
        document.getElementById('become-a-vendor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
      return () => window.clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.hash, isAdminMode, isControlledOpen]);
  const [step, setStep] = useState<FormStep>(1);

  // Step 1: Full Name + Phone (+ optional PIN)
  const [name, setName] = useState(
    !isAdminMode && currentVendor?.brandName && !currentVendor.brandName.startsWith('Vendor ')
      ? currentVendor.brandName
      : ''
  );
  const [phone, setPhone] = useState(!isAdminMode ? currentVendor?.phone || '' : '');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [confirmAddToExistingVendor, setConfirmAddToExistingVendor] = useState(false);

  // Step 2: State + LGA + Town + Market
  const [vendorState, setVendorState] = useState<SEState>(initialState);
  const [vendorLga, setVendorLga] = useState<string>(initialLga);
  const [vendorTown, setVendorTown] = useState<string>(
    getTownsForStateAndLga(initialState, initialLga, markets)[0] || ''
  );
  const [customTownName, setCustomTownName] = useState('');
  const [marketId, setMarketId] = useState<string>('');
  const [unlistedMarketName, setUnlistedMarketName] = useState('');

  // Step 3: Stall Name + What You Sell + Target Audience & Delivery Coverage
  const [stallName, setStallName] = useState('');
  const [whatTheySell, setWhatTheySell] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<ItemCategory[]>([]);
  const [otherCategorySelected, setOtherCategorySelected] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [deliveryConfig, setDeliveryConfig] = useState<SouthEastDeliveryFormValue>(
    EMPTY_SOUTH_EAST_DELIVERY_VALUE
  );

  // Step 4: Upload Cover Picture + Profile Picture + Optional Payout Bank Details
  const [stallImage, setStallImage] = useState('');
  const [stallProfileImage, setStallProfileImage] = useState('');
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [cropTarget, setCropTarget] = useState<'cover' | 'profile'>('cover');
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [processingImg, setProcessingImg] = useState(false);
  const [processingTarget, setProcessingTarget] = useState<'cover' | 'profile' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const profileFileInputRef = useRef<HTMLInputElement | null>(null);

  const [payoutBankName, setPayoutBankName] = useState('');
  const [payoutAccountNumber, setPayoutAccountNumber] = useState('');
  const [payoutAccountName, setPayoutAccountName] = useState('');

  // Plan & Payment controls (prices read strictly from vendorPlanDefinitions; NEVER pre-selected)
  const activePlanList = useMemo(
    () => vendorPlanDefinitions.filter((p) => p.isActive !== false),
    [vendorPlanDefinitions]
  );
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [planErrorHighlight, setPlanErrorHighlight] = useState(false);
  const planSectionRef = useRef<HTMLDivElement | null>(null);
  const [planPaymentStatus, setPlanPaymentStatus] =
    useState<AdminPlanPaymentStatus>('free_trial');
  const [paidAmount, setPaidAmount] = useState<string>('0');
  const [paidDate, setPaidDate] = useState<string>(() => getLocalYmdDate());
  const [collectorAdmin, setCollectorAdmin] = useState<string>(
    collectedByAdminName || activeActorId || (isAppOwner ? 'Owner' : 'Admin')
  );
  const [copiedLogin, setCopiedLogin] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<SubmitVendorOnboardingResult | null>(null);

  const selectedPlanDef = useMemo(() => {
    if (!selectedPlanId) return null;
    return getPlanFromCatalog(vendorPlanDefinitions, selectedPlanId);
  }, [vendorPlanDefinitions, selectedPlanId]);

  useEffect(() => {
    if (!selectedPlanDef) return;
    if (selectedPlanDef.amountNaira <= 0) {
      if (
        planPaymentStatus === 'paid_cash' ||
        planPaymentStatus === 'paid_transfer' ||
        planPaymentStatus === 'paid_paystack'
      ) {
        setPlanPaymentStatus('free_trial');
        setPaidAmount('0');
      }
      return;
    }
    const isPaid =
      planPaymentStatus === 'paid_cash' ||
      planPaymentStatus === 'paid_transfer' ||
      planPaymentStatus === 'paid_paystack';
    if (isPaid) {
      setPaidAmount(String(Math.round(selectedPlanDef.amountNaira || 0)));
    }
  }, [planPaymentStatus, selectedPlanDef]);

  // Detect existing vendor account & stall by entered phone (prevents duplicate vendor accounts)
  const existingPhoneMatch = useMemo(() => {
    const normalized = normalizePhone(phone);
    if (!isValidNigerianPhone(normalized)) return null;
    const matchedVendor = vendors.find(
      (v) => v.role !== 'admin' && normalizePhone(v.phone) === normalized
    );
    const matchedStall = stalls.find(
      (s) =>
        normalizePhone(s.phone || '') === normalized ||
        (matchedVendor && (s.vendorId === matchedVendor.id || s.ownerId === matchedVendor.id))
    );
    if (!matchedVendor && !matchedStall) return null;
    return {
      vendor: matchedVendor,
      stallName: matchedStall?.stallName || matchedVendor?.brandName || matchedVendor?.fullName || normalized,
    };
  }, [phone, vendors, stalls]);

  useEffect(() => {
    setConfirmAddToExistingVendor(false);
  }, [phone]);

  const computedExpiryDateStr = useMemo(() => {
    if (!selectedPlanDef || !selectedPlanDef.durationHours) return '—';
    const expMs = Date.now() + selectedPlanDef.durationHours * 3600000;
    return new Date(expMs).toLocaleDateString('en-NG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, [selectedPlanDef]);

  const availableTowns = useMemo(
    () => getTownsForStateAndLga(vendorState, vendorLga, markets),
    [vendorState, vendorLga, markets]
  );

  const effectiveTownName =
    vendorTown === '__other_town__' ? customTownName.trim() : vendorTown.trim();

  const lgaMarkets = useMemo(
    () =>
      getMarketsForStateAndLga(vendorState, vendorLga, markets, effectiveTownName).filter(
        (m) => m.status === 'active'
      ),
    [vendorState, vendorLga, markets, effectiveTownName]
  );

  // Keep a valid default market selected when State/LGA changes
  useEffect(() => {
    if (
      marketId === '__unlisted_market__' ||
      marketId === '__home_shop__' ||
      marketId === '__online_only__'
    ) {
      return;
    }
    if (lgaMarkets.length > 0 && !lgaMarkets.some((m) => m.id === marketId)) {
      setMarketId(lgaMarkets[0].id);
    } else if (lgaMarkets.length === 0 && !marketId) {
      setMarketId('__home_shop__');
    }
  }, [lgaMarkets, marketId]);

  const selectedMarketObj = useMemo(
    () => lgaMarkets.find((m) => m.id === marketId),
    [lgaMarkets, marketId]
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
      if (!name.trim() || name.trim().length < 2) {
        setError('Real Name is required');
        return false;
      }
      const normalizedPhone = normalizePhone(phone);
      if (!isValidNigerianPhone(normalizedPhone)) {
        setError(PHONE_VALIDATION_ERROR);
        return false;
      }
      if (pin.trim() && !isValidPin(pin)) {
        setError('Stall PIN must be 4 digits (or leave blank to use last 4 digits of phone).');
        return false;
      }
      if (existingPhoneMatch && !confirmAddToExistingVendor) {
        setError(
          `Please confirm you want to add another stall to existing vendor "${existingPhoneMatch.stallName}" (tick the box below).`
        );
        return false;
      }
    } else if (targetStep === 2) {
      if (!vendorState) {
        setError('Please select your State.');
        return false;
      }
      if (!vendorLga) {
        setError('Please select your LGA.');
        return false;
      }
      if (!effectiveTownName) {
        setError('Please select or enter your Town.');
        return false;
      }
      if (marketId === '__unlisted_market__') {
        if (unlistedMarketName.trim().length < 2) {
          setError('Please enter your Market name.');
          return false;
        }
      } else if (!marketId) {
        setError('Please select your Market or Shop Type.');
        return false;
      }
    } else if (targetStep === 3) {
      if (stallName.trim() && stallName.includes('@')) {
        setError('Brand Name cannot be an email address.');
        return false;
      }
      if (whatTheySell.trim().length < 2) {
        setError('Please tell us what you sell (e.g. Yam, Tomatoes, Garri).');
        return false;
      }
      const customCatTrimmed = customCategory.trim();
      const totalSelectedCats = selectedCategories.length + (otherCategorySelected ? 1 : 0);
      if (totalSelectedCats > 3) {
        setError('You can select up to 3 categories.');
        return false;
      }
      if (otherCategorySelected && !customCatTrimmed) {
        setError('Please type your category or deselect "Other (Add your own)".');
        return false;
      }
      if (!deliveryConfig.targetAudienceArea) {
        setError('Please select your Target Audience Area.');
        return false;
      }
      if (deliveryConfig.offersDelivery) {
        const tickedTiers: Array<{ label: string; enabled: boolean; fee: string }> = [
          {
            label: 'My Market Only',
            enabled: deliveryConfig.deliveryInMarketEnabled,
            fee: deliveryConfig.deliveryInMarketFee,
          },
          {
            label: 'My Town Only',
            enabled: deliveryConfig.deliveryInTownEnabled,
            fee: deliveryConfig.deliveryInTownFee,
          },
          {
            label: 'My LGA Only',
            enabled: deliveryConfig.deliveryInLgaEnabled,
            fee: deliveryConfig.deliveryInLgaFee,
          },
          {
            label: 'My State Only',
            enabled: deliveryConfig.deliveryInStateEnabled,
            fee: deliveryConfig.deliveryInStateFee,
          },
          {
            label: 'All South East',
            enabled: deliveryConfig.deliveryOtherSEEnabled,
            fee: deliveryConfig.deliveryOtherSEFee,
          },
        ];
        const enabledOnes = tickedTiers.filter((t) => t.enabled);
        if (enabledOnes.length === 0) {
          setError('Please select at least one Delivery Coverage level.');
          return false;
        }
        const invalidFee = enabledOnes.find((t) => {
          const raw = t.fee.trim();
          if (raw === '') return false;
          const n = Number(raw);
          return !Number.isFinite(n) || n < 0;
        });
        if (invalidFee) {
          setError(`Please enter a valid Delivery Fee (₦) for "${invalidFee.label}" or leave it blank.`);
          return false;
        }
      }
    } else if (targetStep === 4) {
      const bName = payoutBankName.trim();
      const bNum = cleanAccountDigits(payoutAccountNumber);
      const bAcctName = payoutAccountName.trim();
      const anyBank = Boolean(bName || bNum || bAcctName);
      if (anyBank) {
        if (!bName) {
          setError('Please select a Bank Name in Payout Bank Details (or clear all 3 bank fields).');
          return false;
        }
        if (bNum.length !== 10) {
          setError('Account Number must be exactly 10 digits.');
          return false;
        }
        if (isOwnerSafePayAccount(bNum, paymentSettings.accountNumber)) {
          setError("Enter the vendor's own bank account number, NOT the EGO OLE SafePay account.");
          return false;
        }
        if (bAcctName.length < 2) {
          setError('Please enter Account Name in Payout Bank Details.');
          return false;
        }
      }
      if (!selectedPlanId || !selectedPlanDef) {
        setError(PLAN_REQUIRED_ERROR);
        setPlanErrorHighlight(true);
        window.setTimeout(() => {
          planSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 40);
        return false;
      }
      setPlanErrorHighlight(false);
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
    if (selectedCategories.includes(cat)) {
      setError(null);
      setSelectedCategories((prev) => prev.filter((c) => c !== cat));
      return;
    }
    const totalSelected = selectedCategories.length + (otherCategorySelected ? 1 : 0);
    if (totalSelected >= 3) {
      setError('You can select up to 3 categories. Deselect one first.');
      return;
    }
    setError(null);
    setSelectedCategories((prev) => [...prev, cat]);
  };

  const toggleOtherCategory = () => {
    if (otherCategorySelected) {
      setError(null);
      setOtherCategorySelected(false);
      return;
    }
    if (selectedCategories.length >= 3) {
      setError('You can select up to 3 categories. Deselect one first.');
      return;
    }
    setError(null);
    setOtherCategorySelected(true);
  };

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'cover' | 'profile'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (isPureBuyer) {
      setError(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      return;
    }
    if (!file) return;
    setError(null);
    setCropTarget(target);
    setPendingCropFile(file);
    setCropModalOpen(true);
  };

  const handleCropComplete = async (croppedFile: File, cropMeta?: CropResultMeta) => {
    const target = cropTarget;
    setCropModalOpen(false);
    setPendingCropFile(null);
    if (isPureBuyer) {
      setError(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      return;
    }
    setProcessingImg(true);
    setProcessingTarget(target);
    setError(null);
    try {
      const compressed = await compressImageForStorageUpload(
        croppedFile,
        target === 'profile' ? 'stall-profile' : 'stall-cover'
      );
      const entityKey = (stallName || phone || name || 'onboarding').trim();
      const rawPublicUrl = await uploadStallImageToStorage(compressed.blob, entityKey, target);
      if (target === 'profile') {
        setStallProfileImage(rawPublicUrl);
      } else {
        setStallImage(
          cropMeta ? attachCoverCropToUrl(rawPublicUrl, cropMeta) : rawPublicUrl
        );
      }
    } catch (err) {
      setError(formatUploadErrorMessage(err));
    } finally {
      setProcessingImg(false);
      setProcessingTarget(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Never create a stall before user reaches Step 4 summary review
    if (step !== 4) {
      return;
    }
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
    if (!validateStep(4)) {
      setStep(4);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const parseOptionalFee = (raw: string): number | null => {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 0) return null;
        return Math.round(parsed);
      };
      const feeMarket = deliveryConfig.offersDelivery && deliveryConfig.deliveryInMarketEnabled
        ? parseOptionalFee(deliveryConfig.deliveryInMarketFee)
        : null;
      const feeTown = deliveryConfig.offersDelivery && deliveryConfig.deliveryInTownEnabled
        ? parseOptionalFee(deliveryConfig.deliveryInTownFee)
        : null;
      const feeLga = deliveryConfig.offersDelivery && deliveryConfig.deliveryInLgaEnabled
        ? parseOptionalFee(deliveryConfig.deliveryInLgaFee)
        : null;
      const feeState = deliveryConfig.offersDelivery && deliveryConfig.deliveryInStateEnabled
        ? parseOptionalFee(deliveryConfig.deliveryInStateFee)
        : null;
      const feeAllSe = deliveryConfig.offersDelivery && deliveryConfig.deliveryOtherSEEnabled
        ? parseOptionalFee(deliveryConfig.deliveryOtherSEFee)
        : null;
      const activeFees = [feeMarket, feeTown, feeLga, feeState, feeAllSe].filter(
        (f): f is number => f !== null
      );
      const primaryFee =
        deliveryConfig.offersDelivery && activeFees.length > 0 ? Math.min(...activeFees) : null;

      const trimmedCustomCategory = otherCategorySelected ? customCategory.trim() : '';
      const finalCategories: ItemCategory[] = [];
      const seenCategories = new Set<string>();
      for (const cat of [
        ...selectedCategories,
        ...(trimmedCustomCategory ? [trimmedCustomCategory] : []),
      ]) {
        const clean = cat.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seenCategories.has(key)) continue;
        seenCategories.add(key);
        finalCategories.push(clean);
        if (finalCategories.length >= 3) break;
      }

      const resolvedMarketName =
        marketId === '__unlisted_market__'
          ? unlistedMarketName.trim()
          : marketId === '__home_shop__'
            ? 'Home Shop'
            : marketId === '__online_only__'
              ? 'Online Stall'
              : selectedMarketObj?.name || '';

      const isPaidStatus =
        isAdminMode &&
        (planPaymentStatus === 'paid_cash' ||
          planPaymentStatus === 'paid_transfer' ||
          planPaymentStatus === 'paid_paystack');

      const result = await submitVendorOnboardingRequest({
        mode: isAdminMode ? 'admin' : 'vendor',
        allowExistingVendor: Boolean(existingPhoneMatch && confirmAddToExistingVendor),
        name: name.trim(),
        phone: normalizePhone(phone),
        pin: pin.trim() || undefined,
        state: vendorState,
        lga: vendorLga,
        town: effectiveTownName,
        marketId:
          marketId === '__unlisted_market__' ||
          marketId === '__home_shop__' ||
          marketId === '__online_only__'
            ? marketId
            : selectedMarketObj?.id || marketId,
        marketName: resolvedMarketName,
        unlistedMarketName: marketId === '__unlisted_market__' ? unlistedMarketName.trim() : undefined,
        stallName: stallName.trim() || name.trim(),
        whatTheySell: whatTheySell.trim(),
        categories: finalCategories,
        stallImage: stallImage || undefined,
        coverImage: stallImage || undefined,
        profileImage: stallProfileImage || undefined,
        targetAudienceArea: deliveryConfig.targetAudienceArea || undefined,
        offersDelivery: deliveryConfig.offersDelivery,
        deliveryFee: primaryFee,
        deliveryAreas: deliveryConfig.offersDelivery
          ? (deliveryConfig.deliveryAreas || '').trim() || undefined
          : undefined,
        estimatedDeliveryTime: deliveryConfig.offersDelivery
          ? (deliveryConfig.estimatedDeliveryTime || '').trim() || undefined
          : undefined,
        deliveryInMarketEnabled:
          deliveryConfig.offersDelivery && deliveryConfig.deliveryInMarketEnabled,
        deliveryInMarketFee: feeMarket,
        deliveryInTownEnabled:
          deliveryConfig.offersDelivery && deliveryConfig.deliveryInTownEnabled,
        deliveryInTownFee: feeTown,
        deliveryInLgaEnabled:
          deliveryConfig.offersDelivery && deliveryConfig.deliveryInLgaEnabled,
        deliveryInLgaFee: feeLga,
        deliveryInStateEnabled:
          deliveryConfig.offersDelivery && deliveryConfig.deliveryInStateEnabled,
        deliveryInStateFee: feeState,
        deliveryOtherSEEnabled:
          deliveryConfig.offersDelivery && deliveryConfig.deliveryOtherSEEnabled,
        deliveryOtherSEFee: feeAllSe,
        bankName: payoutBankName.trim() || undefined,
        accountNumber: cleanAccountDigits(payoutAccountNumber) || undefined,
        accountName: payoutAccountName.trim() || undefined,
        planId: selectedPlanId,
        ...(isAdminMode
          ? {
              paymentStatus: planPaymentStatus,
              paidAmount: isPaidStatus ? Math.max(0, Math.round(Number(paidAmount) || 0)) : undefined,
              paidDate: isPaidStatus ? paidDate : undefined,
              collectedByAdmin: isPaidStatus ? collectorAdmin.trim() || undefined : undefined,
            }
          : {
              paymentStatus:
                selectedPlanDef && selectedPlanDef.amountNaira > 0
                  ? 'not_paid_yet'
                  : 'free_trial',
            }),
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

  const handleCopyLoginDetails = async () => {
    if (!submittedResult) return;
    const text = [
      'EGO OLE Vendor Login Details',
      `Stall Name: ${submittedResult.stall.stallName}`,
      `Market & State: ${submittedResult.stall.marketName} (${submittedResult.stall.state})`,
      `Login Phone: ${submittedResult.vendor.phone}`,
      `4-Digit PIN: ${submittedResult.pinUsed}`,
      submittedResult.planName ? `Plan: ${submittedResult.planName}` : '',
      submittedResult.planExpiresAt
        ? `Plan Expiry: ${new Date(submittedResult.planExpiresAt).toLocaleDateString('en-NG')}`
        : '',
      typeof window !== 'undefined' ? `Login: ${window.location.origin}/vendor/dashboard` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLogin(true);
      window.setTimeout(() => setCopiedLogin(false), 2500);
    } catch {
      setCopiedLogin(false);
    }
  };

  const resetFormForAnother = () => {
    setSubmittedResult(null);
    setStep(1);
    setName('');
    setPhone('');
    setPin('');
    setShowPin(false);
    setConfirmAddToExistingVendor(false);
    setStallName('');
    setWhatTheySell('');
    setSelectedCategories([]);
    setOtherCategorySelected(false);
    setCustomCategory('');
    setDeliveryConfig(EMPTY_SOUTH_EAST_DELIVERY_VALUE);
    setStallImage('');
    setStallProfileImage('');
    setPayoutBankName('');
    setPayoutAccountNumber('');
    setPayoutAccountName('');
    setSelectedPlanId('');
    setPlanErrorHighlight(false);
    setPlanPaymentStatus('free_trial');
    setPaidAmount('0');
    setPaidDate(getLocalYmdDate());
    setError(null);
    setFormOpen(true);
  };

  return (
    <section
      id={isAdminMode ? undefined : 'become-a-vendor'}
      className={
        isAdminMode
          ? 'w-full'
          : compact
            ? 'mx-auto max-w-lg px-4 sm:px-6'
            : dense
              ? 'mx-auto max-w-7xl px-3 sm:px-6 pb-2'
              : 'mx-auto max-w-7xl px-4 sm:px-6'
      }
    >
      {/* Hidden Gallery / Camera file inputs for Cover & Profile */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="sr-only"
        onChange={(e) => handleFileChange(e, 'cover')}
      />
      <input
        ref={profileFileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="sr-only"
        onChange={(e) => handleFileChange(e, 'profile')}
      />

      <ImageCropModal
        isOpen={cropModalOpen}
        file={pendingCropFile}
        title={cropTarget === 'profile' ? 'Crop Profile Picture' : 'Crop Stall Cover Picture'}
        initialAspect={cropTarget === 'profile' ? '1:1' : '16:10'}
        showSafeArea={cropTarget === 'cover'}
        safeAreaLabel="Keep business name & logo inside"
        onCancel={() => {
          setCropModalOpen(false);
          setPendingCropFile(null);
        }}
        onCropped={(file, cropMeta) => void handleCropComplete(file, cropMeta)}
      />

      <div
        className={
          hideIntroHeader && !isExpanded
            ? 'rounded-2xl overflow-hidden bg-transparent text-[#0A0A0A] border-0 shadow-none'
            : 'rounded-2xl border-2 border-[#D4AF37] bg-[#FFFFFF] text-[#0A0A0A] overflow-hidden shadow-md'
        }
      >
        {/* Compact Black #0A0A0A Header: Public Apply Button OR Admin Mode Header (hidden on Home when opened directly from first card) */}
        {!hideIntroHeader && (
        <div
          className={`bg-[#0A0A0A] text-[#FFFFFF] ${isExpanded ? 'border-b-2 border-[#D4AF37]' : ''} ${
            compact || isAdminMode
              ? 'p-5 space-y-4 sm:space-y-0 sm:flex sm:items-center sm:justify-between gap-4'
              : dense
                ? 'p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4'
                : 'p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5'
          }`}
        >
          <div className={dense ? 'flex items-center gap-2.5 sm:gap-3.5 min-w-0' : 'flex items-center gap-3.5 min-w-0'}>
            <BrandLogo sizeClass={dense ? 'h-10 w-10 sm:h-11 sm:w-11 shrink-0' : 'h-12 w-12 shrink-0'} />
            <div className={dense ? 'min-w-0 space-y-0.5' : 'min-w-0 space-y-1'}>
              <span
                className={
                  dense
                    ? 'inline-flex items-center gap-1 rounded-md bg-[#D4AF37] px-2 py-0.5 text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-wider text-[#0A0A0A]'
                    : 'inline-flex items-center gap-1.5 rounded-md bg-[#D4AF37] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#0A0A0A]'
                }
              >
                <Store className={dense ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
                {isAdminMode ? 'Admin Mode' : 'Vendor Onboarding'}
              </span>
              <h2
                className={
                  dense
                    ? 'text-base sm:text-xl font-extrabold tracking-tight leading-tight text-[#FFFFFF]'
                    : 'text-xl sm:text-2xl font-extrabold tracking-tight text-[#FFFFFF]'
                }
              >
                {isAdminMode
                  ? 'Create Stall for Vendor (Admin Mode)'
                  : 'Become a Vendor on EGO OLE'}
              </h2>
              <p
                className={
                  dense
                    ? 'text-[11.5px] sm:text-xs leading-snug text-[#CCCCCC]'
                    : 'text-xs sm:text-sm text-[#CCCCCC]'
                }
              >
                {isAdminMode
                  ? 'Uses the exact same 4-step vendor onboarding form & database. Stall becomes ACTIVE immediately.'
                  : 'Open your market stall inside the app in under 2 minutes across South East Nigeria.'}
              </p>
            </div>
          </div>

          {isAdminMode ? (
            <div className="flex items-center gap-2 shrink-0">
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-xl border border-[#D4AF37]/60 text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-extrabold cursor-pointer"
                >
                  Close
                </button>
              )}
            </div>
          ) : (
            <div
              className={
                compact
                  ? 'flex flex-col items-stretch gap-2'
                  : dense
                    ? 'flex flex-col items-stretch sm:items-end gap-1.5 shrink-0'
                    : 'flex flex-col items-stretch sm:items-end gap-2 shrink-0'
              }
            >
              {/* SINGLE PRIMARY APPLY CTA BUTTON */}
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={handleOpenForm}
                data-testid="vendor-apply-main-btn"
                className={
                  dense
                    ? 'inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[44px] px-4 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-[#C9A227] to-[#16A34A] hover:brightness-110 active:scale-[0.99] text-[#FFFFFF] text-xs sm:text-sm font-extrabold transition-all shadow-lg cursor-pointer'
                    : 'inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#C9A227] to-[#16A34A] hover:brightness-110 active:scale-[0.99] text-[#FFFFFF] text-sm sm:text-base font-extrabold transition-all shadow-lg cursor-pointer'
                }
              >
                <span>APPLY NOW - Open My Stall →</span>
              </button>

              {/* Small Grey Help Text Link Below (NOT a button) */}
              <p
                className={
                  dense
                    ? 'text-[11px] sm:text-xs text-[#9CA3AF] text-center sm:text-right flex items-center justify-center sm:justify-end gap-1.5'
                    : 'text-xs text-[#9CA3AF] text-center sm:text-right flex items-center justify-center sm:justify-end gap-1.5'
                }
              >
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
          )}
        </div>
        )}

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
                          {isAdminMode
                            ? 'Stall Created & ACTIVE Immediately ✅'
                            : 'Application Submitted — PENDING REVIEW'}
                        </p>
                        <p className="text-xs sm:text-sm text-[#F5F5F5]/90">
                          {isAdminMode ? (
                            <>
                              Stall{' '}
                              <span className="font-bold text-[#FFFFFF]">
                                {submittedResult.stall.stallName} ({submittedResult.stall.marketName},{' '}
                                {submittedResult.stall.state})
                              </span>{' '}
                              is live now.{' '}
                              {submittedResult.reusedExistingVendor
                                ? 'Linked to existing vendor account (no duplicate created).'
                                : 'New vendor account created.'}
                            </>
                          ) : (
                            <>
                              Your stall{' '}
                              <span className="font-bold text-[#FFFFFF]">
                                {submittedResult.stall.stallName} ({submittedResult.stall.marketName})
                              </span>{' '}
                              is saved as <span className="font-bold text-[#D4AF37]">PENDING REVIEW</span> and is hidden from public buyers until Admin approves.{' '}
                              {submittedResult.planAmount && submittedResult.planAmount > 0
                                ? 'Complete bank transfer below — your stall stays Pending Review until payment is confirmed AND Admin approves.'
                                : 'Starter Trial na free — only Admin approval is needed before your stall goes live.'}
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {!isAdminMode && submittedResult.planAmount !== undefined && submittedResult.planAmount > 0 && (
                    <div className="rounded-xl border-2 border-[#D4AF37] bg-[#1A1608] p-4 space-y-2 text-xs">
                      <p className="font-extrabold text-[#D4AF37] uppercase tracking-wider">
                        Payment Instructions — {submittedResult.planName} ({formatNaira(submittedResult.planAmount)})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <span className="text-[#9CA3AF] block">Bank</span>
                          <span className="font-extrabold text-[#FFFFFF]">{paymentSettings.bankName}</span>
                        </div>
                        <div>
                          <span className="text-[#9CA3AF] block">Account Number</span>
                          <span className="font-mono font-extrabold text-[#D4AF37]">{paymentSettings.accountNumber}</span>
                        </div>
                        <div>
                          <span className="text-[#9CA3AF] block">Account Name</span>
                          <span className="font-extrabold text-[#FFFFFF]">{paymentSettings.accountName}</span>
                        </div>
                      </div>
                      <p className="text-[#F5F5F5]/85">
                        Transfer <strong className="text-[#FFFFFF]">{formatNaira(submittedResult.planAmount)}</strong> and use your stall phone{' '}
                        <strong className="font-mono text-[#D4AF37]">{submittedResult.vendor.phone}</strong> as transfer narration. You can also upload payment proof inside <strong className="text-[#FFFFFF]">My Stall</strong>. Stall stays <strong className="text-[#D4AF37]">Pending Review</strong> until payment is confirmed AND Admin approves.
                      </p>
                    </div>
                  )}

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
                    {submittedResult.planName && (
                      <div className="sm:col-span-3 pt-2 border-t border-[#2A2A2A] flex flex-wrap gap-4">
                        <span>
                          <span className="text-[#9CA3AF]">Plan:</span>{' '}
                          <span className="font-extrabold text-[#FFFFFF]">
                            {submittedResult.planName}
                            {submittedResult.planAmount !== undefined
                              ? ` (${submittedResult.planAmount === 0 ? 'FREE' : formatNaira(submittedResult.planAmount)})`
                              : ''}
                          </span>
                        </span>
                        {submittedResult.planExpiresAt && (
                          <span>
                            <span className="text-[#9CA3AF]">Expiry Date:</span>{' '}
                            <span className="font-extrabold text-[#D4AF37]">
                              {new Date(submittedResult.planExpiresAt).toLocaleDateString('en-NG', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          </span>
                        )}
                        <span>
                          <span className="text-[#9CA3AF]">Status:</span>{' '}
                          <span
                            className={`font-extrabold ${
                              isAdminMode ? 'text-[#4ADE80]' : 'text-[#D4AF37]'
                            }`}
                          >
                            {isAdminMode ? 'ACTIVE' : 'PENDING REVIEW'}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {isAdminMode ? (
                      <>
                        <Button
                          type="button"
                          onClick={() => void handleCopyLoginDetails()}
                          className="min-h-[46px] bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] font-extrabold px-5"
                        >
                          <Copy className="h-4 w-4" />
                          {copiedLogin ? 'Copied Login Details!' : 'Copy Login Details'}
                        </Button>
                        {onAdminComplete && (
                          <Button
                            type="button"
                            onClick={() => onAdminComplete(submittedResult)}
                            className="min-h-[46px] bg-gradient-to-r from-[#C9A227] to-[#16A34A] hover:brightness-110 text-[#FFFFFF] font-extrabold px-6"
                          >
                            <Package className="h-4 w-4" />
                            Open Stall &amp; Add Products
                            <ArrowRight className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          onClick={resetFormForAnother}
                          className="min-h-[46px] border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] font-extrabold px-5"
                        >
                          Create Another Stall
                        </Button>
                        {onCancel && (
                          <button
                            type="button"
                            onClick={onCancel}
                            className="text-xs font-bold text-[#9CA3AF] hover:text-[#FFFFFF] underline underline-offset-2 ml-auto cursor-pointer"
                          >
                            Close
                          </button>
                        )}
                      </>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>

                  {!isAdminMode && (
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
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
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
                  className="space-y-5"
                >
                  {/* Top Bar & 4-Step Progress */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base sm:text-lg font-extrabold text-[#0A0A0A]">
                        {isAdminMode
                          ? `Create Stall for Vendor (Admin Mode) — Step ${step} of 4`
                          : `Open Your Stall on EGO OLE — Step ${step} of 4`}
                      </h3>
                      <p className="text-xs text-[#555555]">
                        {isAdminMode
                          ? 'Stall becomes ACTIVE immediately after submit. No 24hr review wait.'
                          : 'Application sent, we go review in 24hrs before your stall goes live.'}
                      </p>
                    </div>
                    {isAdminMode ? (
                      onCancel && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={onCancel}
                            className="text-xs font-bold text-[#555555] hover:text-[#0A0A0A] underline underline-offset-2 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={onCancel}
                            aria-label="Close form"
                            title="Close form"
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D4D4D4] bg-[#F5F5F5] text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setFormOpen(false)}
                          className="text-xs font-bold text-[#555555] hover:text-[#0A0A0A] underline underline-offset-2 whitespace-nowrap cursor-pointer"
                        >
                          Hide form
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormOpen(false)}
                          aria-label="Close vendor application form"
                          title="Close form"
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D4D4D4] bg-[#F5F5F5] text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#FFFFFF] active:scale-95 transition-colors cursor-pointer"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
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
                          1. Real Name *
                        </label>
                        <Input
                          required
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="e.g. Glory Nwugo"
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
                          value={phone}
                          onChange={(e) => {
                            setPhone(normalizePhone(e.target.value));
                            if (error) setError(null);
                          }}
                          placeholder="e.g. 0813 861 1234 or +234 813 861 1234"
                          className="h-11 font-mono bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Lock className="h-3.5 w-3.5 text-[#D4AF37]" />
                          4-Digit Stall PIN (Optional)
                        </label>
                        <div className="relative">
                          <Input
                            type={showPin ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={4}
                            value={pin}
                            onChange={(e) => {
                              setPin(cleanDigits(e.target.value).slice(0, 4));
                              if (error) setError(null);
                            }}
                            placeholder="Blank = last 4 phone digits"
                            className="h-11 pr-10 font-mono bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPin((prev) => !prev)}
                            aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#555555] hover:text-[#0A0A0A] cursor-pointer"
                          >
                            {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      {existingPhoneMatch && (
                        <div className="sm:col-span-3 rounded-xl border-2 border-amber-500 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
                          <p className="font-extrabold">
                            This phone already has a stall: {existingPhoneMatch.stallName}. Add another stall to same vendor?
                          </p>
                          <label className="inline-flex items-center gap-2 cursor-pointer font-bold">
                            <input
                              type="checkbox"
                              checked={confirmAddToExistingVendor}
                              onChange={(e) => {
                                setConfirmAddToExistingVendor(e.target.checked);
                                if (error) setError(null);
                              }}
                              className="h-4 w-4 rounded border-amber-600 text-amber-700 focus:ring-amber-600"
                            />
                            <span>Yes, link this new stall to the same vendor account (no duplicate account)</span>
                          </label>
                        </div>
                      )}
                    </div>
                  )}

                  {/* STEP 2: Choose State + LGA + Town + Market */}
                  {step === 2 && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                              const nextLga = STATE_LGAS[st]?.[0] || '';
                              const nextTowns = getTownsForStateAndLga(st, nextLga, markets);
                              setVendorState(st);
                              setVendorLga(nextLga);
                              setVendorTown(nextTowns[0] || '');
                              setCustomTownName('');
                              const nextMkts = getMarketsForStateAndLga(
                                st,
                                nextLga,
                                markets,
                                nextTowns[0]
                              ).filter((m) => m.status === 'active');
                              setMarketId(nextMkts[0]?.id || '__home_shop__');
                              setError(null);
                            }}
                            className="h-11 w-full rounded-lg border-2 border-[#333333]/25 bg-[#FFFFFF] px-3 text-sm font-bold text-[#0A0A0A] focus:border-[#D4AF37] focus:outline-none"
                          >
                            {SE_STATES_IN_ORDER.map((st) => (
                              <option key={st} value={st}>
                                {st} State
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
                            Choose LGA ({vendorState}) *
                          </label>
                          <select
                            aria-label="Vendor LGA"
                            value={vendorLga}
                            onChange={(e) => {
                              const nextLga = e.target.value;
                              const nextTowns = getTownsForStateAndLga(
                                vendorState,
                                nextLga,
                                markets
                              );
                              setVendorLga(nextLga);
                              setVendorTown(nextTowns[0] || '');
                              setCustomTownName('');
                              const nextMkts = getMarketsForStateAndLga(
                                vendorState,
                                nextLga,
                                markets,
                                nextTowns[0]
                              ).filter((m) => m.status === 'active');
                              setMarketId(nextMkts[0]?.id || '__home_shop__');
                              setError(null);
                            }}
                            className="h-11 w-full rounded-lg border-2 border-[#333333]/25 bg-[#FFFFFF] px-3 text-sm font-bold text-[#0A0A0A] focus:border-[#D4AF37] focus:outline-none"
                          >
                            {(STATE_LGAS[vendorState] || []).map((lgaOption) => (
                              <option key={lgaOption} value={lgaOption}>
                                {lgaOption}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
                            Choose Town ({vendorLga}) *
                          </label>
                          <select
                            aria-label="Vendor Town"
                            value={vendorTown}
                            onChange={(e) => {
                              setVendorTown(e.target.value);
                              if (e.target.value !== '__other_town__') {
                                setCustomTownName('');
                              }
                              setError(null);
                            }}
                            className="h-11 w-full rounded-lg border-2 border-[#333333]/25 bg-[#FFFFFF] px-3 text-sm font-bold text-[#0A0A0A] focus:border-[#D4AF37] focus:outline-none"
                          >
                            {availableTowns.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                            <option value="__other_town__">
                              Other Town (Type Your Own)
                            </option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                            <Store className="h-3.5 w-3.5 text-[#D4AF37]" />
                            Choose Market / Shop Type ({vendorLga}) *
                          </label>
                          <select
                            aria-label="Vendor Market"
                            value={marketId}
                            onChange={(e) => {
                              setMarketId(e.target.value);
                              if (error) setError(null);
                            }}
                            className="h-11 w-full rounded-lg border-2 border-[#333333]/25 bg-[#FFFFFF] px-3 text-sm font-bold text-[#0A0A0A] focus:border-[#D4AF37] focus:outline-none"
                          >
                            {lgaMarkets.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.town || m.lga} · {m.isDaily ? 'EVERYDAY' : m.marketDay})
                              </option>
                            ))}
                            <option value="__home_shop__">
                              Home Shop / Street Shop (Outside Market)
                            </option>
                            <option value="__online_only__">
                              Online Stall / Delivery Only
                            </option>
                            <option value="__unlisted_market__">
                              My Market is Not Listed (Type Below)
                            </option>
                          </select>
                        </div>
                      </div>

                      {vendorTown === '__other_town__' && (
                        <div className="space-y-1.5">
                          <label className="text-xs font-extrabold text-[#0A0A0A]">
                            Type Your Town Name in {vendorLga} *
                          </label>
                          <Input
                            value={customTownName}
                            onChange={(e) => {
                              setCustomTownName(e.target.value);
                              if (error) setError(null);
                            }}
                            placeholder={`Type town name in ${vendorLga}`}
                            className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                          />
                        </div>
                      )}

                      {marketId === '__unlisted_market__' && (
                        <div className="space-y-1.5">
                          <label className="text-xs font-extrabold text-[#0A0A0A]">
                            Type Your Market Name in {effectiveTownName || vendorLga} *
                          </label>
                          <Input
                            value={unlistedMarketName}
                            onChange={(e) => {
                              setUnlistedMarketName(e.target.value);
                              if (error) setError(null);
                            }}
                            placeholder={`e.g. Main Market, ${effectiveTownName || vendorLga}`}
                            className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* STEP 3: Stall Name + What You Sell + Target Audience & Delivery */}
                  {step === 3 && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                            <Store className="h-3.5 w-3.5 text-[#D4AF37]" />
                            Brand Name (Optional - leave empty if you no get brand name)
                          </label>
                          <Input
                            value={stallName}
                            onChange={(e) => {
                              setStallName(e.target.value);
                              if (error) setError(null);
                            }}
                            placeholder="e.g. Glory's Fresh Smoothies"
                            className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                          />
                          <p className="text-[11px] text-[#555555]">
                            If left empty, your store shows your Real Name only.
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

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-extrabold text-[#0A0A0A]">
                            Select Categories (Optional, up to 3):
                          </p>
                          <span className="text-[11px] font-bold text-[#555555]">
                            {selectedCategories.length + (otherCategorySelected ? 1 : 0)}/3 selected
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_CATEGORY_CHIPS.map((cat) => {
                            const selected = selectedCategories.includes(cat);
                            return (
                              <button
                                key={cat}
                                type="button"
                                aria-pressed={selected}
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
                          <button
                            type="button"
                            aria-pressed={otherCategorySelected}
                            onClick={toggleOtherCategory}
                            className={`h-8 px-3 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                              otherCategorySelected
                                ? 'border-[#0A0A0A] bg-[#0A0A0A] text-[#D4AF37]'
                                : 'border-[#D4AF37]/60 bg-[#FFFDF5] text-[#333333] hover:border-[#0A0A0A]'
                            }`}
                          >
                            Other (Add your own)
                          </button>
                        </div>
                        {otherCategorySelected && (
                          <div className="pt-1 space-y-1">
                            <label className="text-xs font-bold text-[#0A0A0A]">
                              Type your category
                            </label>
                            <Input
                              value={customCategory}
                              onChange={(e) => {
                                setCustomCategory(e.target.value);
                                if (error) setError(null);
                              }}
                              placeholder="e.g. Furniture & Interiors"
                              aria-label="Type your category"
                              maxLength={60}
                              className="h-10 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#D4AF37]/70 focus:border-[#D4AF37]"
                            />
                            <p className="text-[11px] text-[#555555]">
                              Saved for your stall only until admin approves it for the main list.
                            </p>
                          </div>
                        )}
                      </div>

                      <SouthEastDeliveryFields
                        value={deliveryConfig}
                        onChange={(next) => {
                          setDeliveryConfig(next);
                          if (error) setError(null);
                        }}
                        selectedState={vendorState}
                        selectedLga={vendorLga}
                        selectedTown={effectiveTownName}
                        selectedMarket={
                          marketId === '__home_shop__'
                            ? 'Home Shop'
                            : marketId === '__online_only__'
                              ? 'Online Stall'
                              : marketId === '__unlisted_market__'
                                ? unlistedMarketName.trim()
                                : selectedMarketObj?.name || ''
                        }
                        audienceTitle="Select Your Target Audience Area"
                        deliveryQuestion="Do you offer delivery?"
                        compact
                      />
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
                            4. Upload Cover Picture &amp; Profile Picture (Optional)
                          </p>
                          <p className="text-xs text-[#555555]">
                            Add both your stall banner (Cover Picture) and circular shop logo/avatar (Profile Picture) now. You can update them anytime later.
                          </p>
                        </div>
                      </div>

                      {/* Combined live stall header preview */}
                      <div className="rounded-xl border border-[#E5E5E5] overflow-hidden bg-[#FFFFFF]">
                        <div className="relative h-28 sm:h-36 w-full bg-[#0A0A0A]">
                          {stallImage ? (
                            <img
                              src={stallImage}
                              alt={stallName ? `${stallName} cover` : 'Cover preview'}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-r from-[#0A0A0A] via-[#1B1B1B] to-[#0A0A0A] text-[#D4AF37]/80 text-xs font-bold gap-2">
                              <Camera className="h-4 w-4" />
                              <span>No Cover Picture Selected</span>
                            </div>
                          )}
                          <div className="absolute -bottom-8 left-4 h-16 w-16 rounded-full border-4 border-[#FFFFFF] bg-[#0A0A0A] overflow-hidden shadow-md flex items-center justify-center">
                            {stallProfileImage ? (
                              <img
                                src={stallProfileImage}
                                alt={stallName ? `${stallName} profile` : 'Profile preview'}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Store className="h-6 w-6 text-[#D4AF37]" />
                            )}
                          </div>
                        </div>
                        <div className="pt-10 pb-3 px-4 text-xs space-y-0.5">
                          <p className="font-extrabold text-[#0A0A0A]">{stallName || 'Your Stall'}</p>
                          <p className="text-[#444444]">
                            Owner: <span className="font-bold">{name}</span> ({phone})
                          </p>
                          <p className="text-[#444444]">
                            Location:{' '}
                            <span className="font-bold">
                              {marketId === '__unlisted_market__'
                                ? unlistedMarketName
                                : marketId === '__home_shop__'
                                  ? 'Home Shop'
                                  : marketId === '__online_only__'
                                    ? 'Online Stall'
                                    : selectedMarketObj?.name || ''}{' '}
                              · {effectiveTownName || vendorLga}, {vendorLga}, {vendorState}
                            </span>
                          </p>
                          <p className="text-[#444444]">
                            Items: <span className="font-bold">{whatTheySell}</span>
                          </p>
                        </div>
                      </div>

                      {/* Two separate upload boxes: Cover Picture + Profile Picture */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Cover Picture Card */}
                        <div className="rounded-xl border-2 border-dashed border-[#D4AF37] bg-[#FAFAFA] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-extrabold text-[#0A0A0A]">Cover Picture (Banner)</p>
                              <p className="text-[11px] text-[#666666]">Wide shop/goods banner (16:9)</p>
                            </div>
                          </div>
                          <div className="aspect-[16/9] w-full rounded-lg overflow-hidden bg-[#0A0A0A] flex items-center justify-center border border-[#E5E5E5]">
                            {stallImage ? (
                              <img
                                src={stallImage}
                                alt="Cover preview"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="text-center p-2 text-[#D4AF37]/90">
                                <ImagePlus className="h-6 w-6 mx-auto mb-1" />
                                <p className="text-[11px] font-bold">No cover yet</p>
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={isPureBuyer || processingImg || submitting}
                              onClick={() => fileInputRef.current?.click()}
                              className="h-10 px-3 border-2 border-[#0A0A0A] text-[#0A0A0A] text-xs font-extrabold"
                            >
                              {stallImage ? (
                                <>
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  <span>{processingTarget === 'cover' ? 'Uploading...' : 'Change Cover'}</span>
                                </>
                              ) : (
                                <>
                                  <ImagePlus className="h-3.5 w-3.5" />
                                  <span>{processingTarget === 'cover' ? 'Uploading...' : 'Upload Cover Picture'}</span>
                                </>
                              )}
                            </Button>
                            {stallImage && (
                              <button
                                type="button"
                                onClick={() => setStallImage('')}
                                className="inline-flex items-center gap-1 h-10 px-2.5 rounded-lg border border-[#DC2626] text-xs font-bold text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Remove
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Profile Picture Card */}
                        <div className="rounded-xl border-2 border-dashed border-[#D4AF37] bg-[#FAFAFA] p-3.5 space-y-2.5">
                          <div>
                            <p className="text-xs font-extrabold text-[#0A0A0A]">Profile Picture (Logo / Photo)</p>
                            <p className="text-[11px] text-[#666666]">Square/circular shop logo (1:1)</p>
                          </div>
                          <div className="aspect-[16/9] w-full rounded-lg bg-[#0A0A0A] flex items-center justify-center border border-[#E5E5E5]">
                            <div className="h-20 w-20 rounded-full border-2 border-[#D4AF37] overflow-hidden bg-[#1A1A1A] flex items-center justify-center">
                              {stallProfileImage ? (
                                <img
                                  src={stallProfileImage}
                                  alt="Profile preview"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="text-center text-[#D4AF37]/90">
                                  <Store className="h-6 w-6 mx-auto" />
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={isPureBuyer || processingImg || submitting}
                              onClick={() => profileFileInputRef.current?.click()}
                              className="h-10 px-3 border-2 border-[#0A0A0A] text-[#0A0A0A] text-xs font-extrabold"
                            >
                              {stallProfileImage ? (
                                <>
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  <span>{processingTarget === 'profile' ? 'Uploading...' : 'Change Profile'}</span>
                                </>
                              ) : (
                                <>
                                  <ImagePlus className="h-3.5 w-3.5" />
                                  <span>{processingTarget === 'profile' ? 'Uploading...' : 'Upload Profile Picture'}</span>
                                </>
                              )}
                            </Button>
                            {stallProfileImage && (
                              <button
                                type="button"
                                onClick={() => setStallProfileImage('')}
                                className="inline-flex items-center gap-1 h-10 px-2.5 rounded-lg border border-[#DC2626] text-xs font-bold text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Optional Payout Bank Details (vendor's own receiving bank — separate from EGO OLE account) */}
                      <div className="rounded-xl border-2 border-[#D4AF37]/60 bg-[#FAFAFA] p-4 space-y-3">
                        <div className="flex items-start gap-2.5">
                          <Landmark className="h-4 w-4 text-[#C9A227] shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs sm:text-sm font-extrabold text-[#0A0A0A]">
                              Payout Bank Details (Optional - for Direct Pay and Safe Pay payout. You can add later in My Stall)
                            </p>
                            <p className="text-[11px] text-[#555555]">
                              This is the vendor&apos;s own bank account for receiving buyer payments and Safe Pay payouts. It is different from EGO OLE&apos;s plan-payment bank account. If you fill one field, all 3 are required.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-[#0A0A0A]">Bank Name</label>
                            <select
                              aria-label="Payout Bank Name"
                              value={payoutBankName}
                              onChange={(e) => {
                                setPayoutBankName(e.target.value);
                                if (error) setError(null);
                              }}
                              className="h-11 w-full rounded-lg border-2 border-[#333333]/25 bg-[#FFFFFF] px-3 text-sm font-semibold text-[#0A0A0A] focus:border-[#D4AF37] focus:outline-none"
                            >
                              <option value="">-- Select Bank --</option>
                              {NIGERIAN_BANKS.map((bank) => (
                                <option key={bank} value={bank}>
                                  {bank}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-[#0A0A0A]">Account Number (10 digits)</label>
                            <Input
                              inputMode="numeric"
                              maxLength={10}
                              value={payoutAccountNumber}
                              onChange={(e) => {
                                setPayoutAccountNumber(cleanAccountDigits(e.target.value).slice(0, 10));
                                if (error) setError(null);
                              }}
                              placeholder="e.g. 0123456789"
                              className="h-11 font-mono bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-[#0A0A0A]">Account Name</label>
                            <Input
                              value={payoutAccountName}
                              onChange={(e) => {
                                setPayoutAccountName(e.target.value);
                                if (error) setError(null);
                              }}
                              placeholder="e.g. Glory Nwugo"
                              className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Plan Selection (REQUIRED in BOTH Vendor Mode & Admin Mode — NEVER pre-selected) */}
                      <div
                        ref={planSectionRef}
                        data-testid="onboarding-plan-section"
                        className={`rounded-xl border-2 p-4 space-y-3 transition-colors ${
                          planErrorHighlight && !selectedPlanId
                            ? 'border-[#DC2626] bg-[#DC2626]/5 ring-2 ring-[#DC2626]/30'
                            : 'border-[#0A0A0A] bg-[#0A0A0A]/5'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5 flex-wrap">
                          <div className="flex items-start gap-2.5">
                            <CreditCard className="h-4 w-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                            <div>
                              <p className="text-xs sm:text-sm font-extrabold text-[#0A0A0A]">
                                {isAdminMode
                                  ? 'Select Plan & Payment (Admin Mode) *'
                                  : 'Select a Plan (Required) *'}
                              </p>
                              <p className="text-[11px] text-[#555555]">
                                Clicking a plan card ONLY selects it — nothing is created until you click{' '}
                                <strong>{isAdminMode ? 'Create Stall' : 'Submit Application'}</strong>. Starter Trial na free (₦0).
                              </p>
                            </div>
                          </div>
                          {selectedPlanDef ? (
                            <span className="rounded-md bg-[#16A34A] text-[#FFFFFF] px-2.5 py-1 text-[11px] font-extrabold">
                              Selected: {selectedPlanDef.name}
                            </span>
                          ) : (
                            <span className="rounded-md bg-[#DC2626]/10 border border-[#DC2626]/40 text-[#DC2626] px-2.5 py-1 text-[11px] font-extrabold">
                              No plan selected yet
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {activePlanList.map((p) => {
                            const isSelected = selectedPlanId === p.id;
                            const durLabel =
                              p.durationLabel ||
                              (p.durationHours >= 24
                                ? `${Math.round(p.durationHours / 24)} ${Math.round(p.durationHours / 24) === 1 ? 'day' : 'days'}`
                                : `${p.durationHours} hrs`);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => {
                                  setSelectedPlanId(p.id);
                                  setPlanErrorHighlight(false);
                                  if (error === PLAN_REQUIRED_ERROR) setError(null);
                                  if (p.amountNaira <= 0) {
                                    setPlanPaymentStatus('free_trial');
                                    setPaidAmount('0');
                                  } else if (isAdminMode && planPaymentStatus === 'free_trial') {
                                    setPlanPaymentStatus('not_paid_yet');
                                  }
                                }}
                                className={`text-left rounded-xl border-2 p-3 transition-all cursor-pointer ${
                                  isSelected
                                    ? 'border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] shadow-md'
                                    : 'border-[#E5E5E5] bg-[#FFFFFF] text-[#0A0A0A] hover:border-[#D4AF37]/70'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-xs font-extrabold truncate">{p.name}</p>
                                    <p
                                      className={`font-mono text-base font-extrabold ${
                                        isSelected ? 'text-[#D4AF37]' : 'text-[#0A0A0A]'
                                      }`}
                                    >
                                      {p.amountNaira === 0 ? '₦0 (FREE)' : formatNaira(p.amountNaira)}
                                    </p>
                                  </div>
                                  <span
                                    className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 border ${
                                      isSelected
                                        ? 'border-[#D4AF37] bg-[#D4AF37] text-[#0A0A0A]'
                                        : 'border-[#CCCCCC] bg-transparent'
                                    }`}
                                  >
                                    {isSelected && <Check className="h-3.5 w-3.5" />}
                                  </span>
                                </div>
                                <p
                                  className={`text-[11px] mt-1 ${
                                    isSelected ? 'text-[#CCCCCC]' : 'text-[#555555]'
                                  }`}
                                >
                                  {durLabel} ·{' '}
                                  {p.productLimit < 0
                                    ? 'Unlimited products'
                                    : `Max ${p.productLimit} ${p.productLimit === 1 ? 'product' : 'products'}`}
                                </p>
                              </button>
                            );
                          })}
                        </div>

                        {planErrorHighlight && !selectedPlanId && (
                          <p className="text-xs font-extrabold text-[#DC2626]" role="alert">
                            {PLAN_REQUIRED_ERROR}
                          </p>
                        )}

                        {isAdminMode && selectedPlanDef && (
                          <div className="pt-2 border-t border-[#0A0A0A]/15 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-xs font-bold text-[#0A0A0A]">Payment Status</label>
                                <select
                                  aria-label="Plan Payment Status"
                                  value={planPaymentStatus}
                                  onChange={(e) =>
                                    setPlanPaymentStatus(e.target.value as AdminPlanPaymentStatus)
                                  }
                                  className="h-11 w-full rounded-lg border-2 border-[#333333]/25 bg-[#FFFFFF] px-3 text-sm font-semibold text-[#0A0A0A] focus:border-[#D4AF37] focus:outline-none"
                                >
                                  <option value="free_trial">Free Trial</option>
                                  <option value="paid_cash">Paid Cash</option>
                                  <option value="paid_transfer">Paid Transfer</option>
                                  <option value="paid_paystack">Paid Paystack</option>
                                  <option value="not_paid_yet">Not Paid Yet</option>
                                </select>
                              </div>
                            </div>

                            {(planPaymentStatus === 'paid_cash' ||
                              planPaymentStatus === 'paid_transfer' ||
                              planPaymentStatus === 'paid_paystack') && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                  <label className="text-xs font-bold text-[#0A0A0A]">Amount Paid (₦)</label>
                                  <Input
                                    type="number"
                                    min={0}
                                    inputMode="numeric"
                                    value={paidAmount}
                                    onChange={(e) => setPaidAmount(e.target.value)}
                                    className="h-11 font-mono bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-xs font-bold text-[#0A0A0A]">Payment Date</label>
                                  <Input
                                    type="date"
                                    value={paidDate}
                                    onChange={(e) => setPaidDate(e.target.value)}
                                    className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-xs font-bold text-[#0A0A0A]">Collected By Admin</label>
                                  <Input
                                    value={collectorAdmin}
                                    onChange={(e) => setCollectorAdmin(e.target.value)}
                                    placeholder="Admin name or email"
                                    className="h-11 bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/25 focus:border-[#D4AF37]"
                                  />
                                </div>
                              </div>
                            )}

                            <div className="rounded-lg bg-[#FFFFFF] border border-[#E5E5E5] px-3 py-2 text-[11px] text-[#333333] flex flex-wrap gap-x-4 gap-y-1">
                              <span>
                                Start Date: <strong className="text-[#0A0A0A]">Today</strong>
                              </span>
                              <span>
                                Expiry Date:{' '}
                                <strong className="text-[#0A0A0A]">{computedExpiryDateStr}</strong>
                              </span>
                              <span>
                                Selected Plan:{' '}
                                <strong className="text-[#0A0A0A]">{selectedPlanDef.name}</strong>
                              </span>
                              <span>
                                Includes {selectedPlanDef.graceDays ?? DEFAULT_GRACE_PERIOD_DAYS} days grace + expiry reminders.
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Final Summary Review before Submit / Create */}
                      <div className="rounded-xl border border-[#D4AF37]/70 bg-[#FFFDF5] p-4 space-y-2 text-xs">
                        <p className="font-extrabold text-[#0A0A0A] uppercase tracking-wider">
                          Summary Review Before {isAdminMode ? 'Creating Stall' : 'Submitting Application'}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[#333333]">
                          <p>
                            Vendor: <strong className="text-[#0A0A0A]">{name || '—'}</strong> ({normalizePhone(phone) || '—'})
                          </p>
                          <p>
                            Stall / Brand: <strong className="text-[#0A0A0A]">{stallName || name || '—'}</strong>
                          </p>
                          <p>
                            Location:{' '}
                            <strong className="text-[#0A0A0A]">
                              {marketId === '__unlisted_market__'
                                ? unlistedMarketName
                                : marketId === '__home_shop__'
                                  ? 'Home Shop'
                                  : marketId === '__online_only__'
                                    ? 'Online Stall'
                                    : selectedMarketObj?.name || '—'}
                              , {effectiveTownName || vendorLga}, {vendorState}
                            </strong>
                          </p>
                          <p>
                            Plan:{' '}
                            <strong className={selectedPlanDef ? 'text-[#16A34A]' : 'text-[#DC2626]'}>
                              {selectedPlanDef
                                ? `${selectedPlanDef.name} (${
                                    selectedPlanDef.amountNaira === 0
                                      ? 'FREE'
                                      : formatNaira(selectedPlanDef.amountNaira)
                                  })`
                                : 'Not selected yet'}
                            </strong>
                          </p>
                          <p>
                            What You Sell: <strong className="text-[#0A0A0A]">{whatTheySell || '—'}</strong>
                          </p>
                          <p>
                            Status After Submit:{' '}
                            <strong className={isAdminMode ? 'text-[#16A34A]' : 'text-[#B45309]'}>
                              {isAdminMode ? 'ACTIVE IMMEDIATELY' : 'PENDING REVIEW (Admin Approval)'}
                            </strong>
                          </p>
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
                        {submitting
                          ? isAdminMode
                            ? 'Creating Stall...'
                            : 'Submitting Application...'
                          : isAdminMode
                            ? 'Create Stall'
                            : 'Submit Application'}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
