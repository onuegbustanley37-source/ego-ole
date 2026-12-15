import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Camera,
  Check,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { ONLY_ADMIN_CAN_CHANGE_MSG } from '../lib/picturePermissions';
import {
  resolveMarketCity,
  resolveMarketTown,
  SE_CITY_FILTERS,
  SE_STATES,
  STATE_LGAS,
} from '../data/igboMarkets';
import {
  getEffectiveMarketDays,
  getMarketScheduleSummary,
  MARKET_DAYS,
} from '../lib/igboCalendar';
import {
  compressMarketImageForUpload,
  formatUploadErrorMessage,
} from '../lib/imageUpload';
import { uploadMarketImageToStorage } from '../lib/supabase';
import { Market, MarketDay, SECityFilter, SEState } from '../types/market';
import { ImageCropModal } from './ImageCropModal';
import { MarketCoverVisual } from './MarketImage';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Input } from './ui/input';

type CropTarget =
  | { kind: 'cover' }
  | { kind: 'gallery'; slotIndex: number }
  | null;

const CORE_FIVE_MARKET_ORDER = new Map<string, number>([
  ['mkt_ariaria_aba', 0],
  ['mkt_onitsha_main', 1],
  ['mkt_ogbete_enugu', 2],
  ['mkt_relief_owerri', 3],
  ['mkt_eke_awka', 4],
]);

function isValidHttpImageLink(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const AdminMarketsManager: React.FC = () => {
  const { markets, isAdmin, updateAdminMarket, refreshMarketsFromSupabase } = useMarket();

  const [cityFilter, setCityFilter] = useState<SECityFilter>('All SE');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingMarketId, setEditingMarketId] = useState<string | null>(null);

  // Draft fields for the market currently being edited
  const [draftName, setDraftName] = useState('');
  const [draftTown, setDraftTown] = useState('');
  const [draftState, setDraftState] = useState<SEState>('Anambra');
  const [draftLga, setDraftLga] = useState(STATE_LGAS['Anambra'][0]);
  const [draftLocation, setDraftLocation] = useState('');
  const [draftAddress, setDraftAddress] = useState('');
  const [draftLat, setDraftLat] = useState('');
  const [draftLng, setDraftLng] = useState('');
  const [draftIsDaily, setDraftIsDaily] = useState(false);
  const [draftDays, setDraftDays] = useState<MarketDay[]>(['Eke']);
  const [draftImage, setDraftImage] = useState('');
  const [draftImageLink, setDraftImageLink] = useState('');
  const [draftGallery, setDraftGallery] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [processingImg, setProcessingImg] = useState(false);
  const [refreshingList, setRefreshingList] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // File picker + Crop modal state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cropTarget, setCropTarget] = useState<CropTarget>(null);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);

  const filteredMarkets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = markets.filter((m) => {
      const city = resolveMarketCity(m) || '';
      if (cityFilter !== 'All SE' && city !== cityFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        city.toLowerCase().includes(q) ||
        m.state.toLowerCase().includes(q) ||
        m.lga.toLowerCase().includes(q) ||
        m.location.toLowerCase().includes(q)
      );
    });

    // Prioritize the 5 main markets (Ariaria, Onitsha, Ogbete, Relief, Eke Awka) first
    return [...list].sort((a, b) => {
      const aRank = CORE_FIVE_MARKET_ORDER.get(a.id) ?? 999;
      const bRank = CORE_FIVE_MARKET_ORDER.get(b.id) ?? 999;
      if (aRank !== bRank) return aRank - bRank;
      return 0;
    });
  }, [markets, cityFilter, searchQuery]);

  const openEditor = (m: Market) => {
    if (editingMarketId === m.id) {
      setEditingMarketId(null);
      return;
    }
    const effective = getEffectiveMarketDays(m);
    const existingImg = (m.image || m.imageUrl || m.coverImage || '').trim();
    setEditingMarketId(m.id);
    setDraftName(m.name);
    setDraftTown(m.town || resolveMarketTown(m));
    setDraftState(m.state);
    setDraftLga(m.lga);
    setDraftLocation(m.location);
    setDraftAddress(m.address || m.location);
    setDraftLat(m.latitude !== undefined ? String(m.latitude) : '');
    setDraftLng(m.longitude !== undefined ? String(m.longitude) : '');
    setDraftIsDaily(effective.isDaily);
    setDraftDays(effective.days);
    setDraftImage(existingImg);
    setDraftImageLink(/^https?:\/\//i.test(existingImg) ? existingImg : '');
    setDraftGallery(
      Array.isArray(m.gallery)
        ? m.gallery.map((g) => (g || '').trim()).filter(Boolean).slice(0, 4)
        : []
    );
    setStatusLabel('');
    setErrMsg(null);
    setMsg(null);
  };

  const handleManualRefresh = async () => {
    setRefreshingList(true);
    setErrMsg(null);
    try {
      await refreshMarketsFromSupabase();
      setMsg('Market list refreshed fresh from Supabase.');
    } catch (err) {
      setErrMsg(
        err instanceof Error
          ? err.message
          : 'Could not refresh markets from Supabase.'
      );
    } finally {
      setRefreshingList(false);
    }
  };

  const triggerFilePick = (target: CropTarget) => {
    setErrMsg(null);
    setMsg(null);
    if (!isAdmin) {
      setErrMsg(ONLY_ADMIN_CAN_CHANGE_MSG);
      return;
    }
    setCropTarget(target);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isAdmin) {
      e.target.value = '';
      setErrMsg(ONLY_ADMIN_CAN_CHANGE_MSG);
      return;
    }
    const file = e.target.files?.[0];
    if (!file || !cropTarget) return;
    setPendingCropFile(file);
    setCropModalOpen(true);
  };

  const handleCropComplete = async (croppedFile: File) => {
    const target = cropTarget;
    setCropModalOpen(false);
    setPendingCropFile(null);
    if (!isAdmin) {
      setErrMsg(ONLY_ADMIN_CAN_CHANGE_MSG);
      return;
    }
    if (!target || !editingMarketId) return;

    const currentMarket = markets.find((m) => m.id === editingMarketId);
    if (!currentMarket) return;

    setProcessingImg(true);
    setErrMsg(null);
    setMsg(null);

    try {
      const kind = target.kind === 'cover' ? 'market-cover' : 'market-gallery';
      setStatusLabel('Compressing picture (max 800KB)...');
      const compressed = await compressMarketImageForUpload(
        croppedFile,
        kind,
        (_pct, stage) => setStatusLabel(stage)
      );

      setStatusLabel('Uploading to Supabase Storage (market-images)...');
      const slotName =
        target.kind === 'cover' ? 'cover' : `gallery-${target.slotIndex + 1}`;
      const publicUrl = await uploadMarketImageToStorage(
        compressed.blob,
        currentMarket.id,
        slotName
      );

      setStatusLabel('Updating Supabase database (image_url)...');
      const effectiveDays = draftIsDaily ? [...MARKET_DAYS] : draftDays;

      if (target.kind === 'cover') {
        setDraftImage(publicUrl);
        setDraftImageLink(publicUrl);
        const saved = await updateAdminMarket(currentMarket.id, {
          name: draftName || currentMarket.name,
          state: draftState,
          lga: draftLga,
          location: draftLocation || currentMarket.location,
          isDaily: draftIsDaily,
          marketDays: effectiveDays.length > 0 ? effectiveDays : [currentMarket.marketDay],
          image: publicUrl,
          gallery: draftGallery.filter(Boolean).slice(0, 4),
        });
        setDraftImage((saved.image || publicUrl).trim());
        setDraftImageLink((saved.image || publicUrl).trim());
        setMsg(
          `Saved Successfully! "${saved.name}" cover picture is uploaded to Supabase Storage (market-images) and live across Admin & User views.`
        );
      } else {
        const nextGallery = [...draftGallery];
        if (target.slotIndex < nextGallery.length) {
          nextGallery[target.slotIndex] = publicUrl;
        } else {
          nextGallery.push(publicUrl);
        }
        const cleanedGallery = nextGallery.filter(Boolean).slice(0, 4);
        setDraftGallery(cleanedGallery);
        const saved = await updateAdminMarket(currentMarket.id, {
          name: draftName || currentMarket.name,
          state: draftState,
          lga: draftLga,
          location: draftLocation || currentMarket.location,
          isDaily: draftIsDaily,
          marketDays: effectiveDays.length > 0 ? effectiveDays : [currentMarket.marketDay],
          image: draftImage,
          gallery: cleanedGallery,
        });
        setMsg(
          `Saved Successfully! Gallery photo ${target.slotIndex + 1} for "${saved.name}" is saved to Supabase.`
        );
      }
    } catch (err) {
      setErrMsg(formatUploadErrorMessage(err));
    } finally {
      setProcessingImg(false);
      setStatusLabel('');
      setCropTarget(null);
    }
  };

  const handleSavePastedLink = async (m: Market) => {
    if (!isAdmin) {
      setErrMsg(ONLY_ADMIN_CAN_CHANGE_MSG);
      return;
    }
    const cleanLink = draftImageLink.trim();
    if (!isValidHttpImageLink(cleanLink)) {
      setErrMsg(
        'Please paste a valid image link starting with https:// or http:// (for example: https://i.ibb.co/...).'
      );
      return;
    }

    setSaving(true);
    setStatusLabel('Saving pasted image link to Supabase...');
    setErrMsg(null);
    setMsg(null);
    try {
      const effectiveDays = draftIsDaily ? [...MARKET_DAYS] : draftDays;
      const saved = await updateAdminMarket(m.id, {
        name: draftName || m.name,
        state: draftState,
        lga: draftLga,
        location: draftLocation || m.location,
        isDaily: draftIsDaily,
        marketDays: effectiveDays.length > 0 ? effectiveDays : [m.marketDay],
        image: cleanLink,
        gallery: draftGallery.filter(Boolean).slice(0, 4),
      });
      setDraftImage((saved.image || cleanLink).trim());
      setDraftImageLink((saved.image || cleanLink).trim());
      setMsg(
        `Saved Successfully! "${saved.name}" picture link saved directly as image_url in Supabase.`
      );
    } catch (err) {
      setErrMsg(
        err instanceof Error
          ? err.message
          : 'Could not save image link to Supabase. Please try again.'
      );
    } finally {
      setSaving(false);
      setStatusLabel('');
    }
  };

  const handleToggleDaily = (checked: boolean) => {
    setDraftIsDaily(checked);
    if (checked) {
      setDraftDays([...MARKET_DAYS]);
    } else if (draftDays.length === 0) {
      setDraftDays(['Eke']);
    }
  };

  const handleToggleDay = (day: MarketDay) => {
    if (draftIsDaily) {
      const remaining = MARKET_DAYS.filter((d) => d !== day);
      setDraftIsDaily(false);
      setDraftDays(remaining.length > 0 ? remaining : [day]);
      return;
    }
    const exists = draftDays.includes(day);
    if (exists) {
      const remaining = draftDays.filter((d) => d !== day);
      if (remaining.length === 0) {
        return;
      }
      setDraftDays(remaining);
    } else {
      const next = MARKET_DAYS.filter((d) => draftDays.includes(d) || d === day);
      setDraftDays(next);
    }
  };

  const handleSaveMarket = async (m: Market) => {
    if (!isAdmin) {
      setErrMsg(ONLY_ADMIN_CAN_CHANGE_MSG);
      return;
    }
    const pastedTrimmed = draftImageLink.trim();
    if (pastedTrimmed && pastedTrimmed !== draftImage.trim() && !isValidHttpImageLink(pastedTrimmed)) {
      setErrMsg(
        'Paste Image Link must be a valid URL starting with https:// or http:// (or clear the link box).'
      );
      return;
    }

    const finalImage =
      pastedTrimmed && isValidHttpImageLink(pastedTrimmed)
        ? pastedTrimmed
        : draftImage.trim();

    setSaving(true);
    setStatusLabel('Saving market changes to Supabase...');
    setErrMsg(null);
    setMsg(null);
    try {
      const parsedLat = draftLat.trim() ? parseFloat(draftLat.trim()) : undefined;
      const parsedLng = draftLng.trim() ? parseFloat(draftLng.trim()) : undefined;
      const saved = await updateAdminMarket(m.id, {
        name: draftName,
        town: draftTown.trim() || resolveMarketTown(m),
        state: draftState,
        lga: draftLga,
        location: draftLocation.trim() || draftAddress.trim(),
        address: draftAddress.trim() || draftLocation.trim(),
        latitude: Number.isFinite(parsedLat) ? parsedLat : undefined,
        longitude: Number.isFinite(parsedLng) ? parsedLng : undefined,
        isDaily: draftIsDaily,
        marketDays: draftIsDaily ? [...MARKET_DAYS] : draftDays,
        image: finalImage,
        gallery: draftGallery.filter(Boolean).slice(0, 4),
      });
      setDraftImage((saved.image || finalImage).trim());
      setMsg(
        `Saved Successfully! "${saved.name}" updated in Supabase and refreshed across Homepage, All Markets, and Market Page.`
      );
      setEditingMarketId(null);
    } catch (err) {
      setErrMsg(
        err instanceof Error
          ? err.message
          : 'Could not save market changes to Supabase. Please try again.'
      );
    } finally {
      setSaving(false);
      setStatusLabel('');
    }
  };

  const draftSchedulePreview = useMemo(
    () =>
      getMarketScheduleSummary({
        marketDay: draftDays[0] || 'Eke',
        marketDays: draftDays,
        isDaily: draftIsDaily,
      }),
    [draftDays, draftIsDaily]
  );

  return (
    <Card className="p-4 sm:p-6 space-y-4">
      {!isAdmin && (
        <div
          role="alert"
          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-xs sm:text-sm font-extrabold text-[#DC2626] flex items-center gap-2"
        >
          <Lock className="h-4 w-4 shrink-0" />
          <span>{ONLY_ADMIN_CAN_CHANGE_MSG}</span>
        </div>
      )}
      {/* Hidden shared file input for Phone Gallery / Camera */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={handleFileSelected}
      />

      <ImageCropModal
        isOpen={cropModalOpen}
        file={pendingCropFile}
        title={
          cropTarget?.kind === 'cover'
            ? 'Crop Market Cover Picture'
            : 'Crop Gallery Photo'
        }
        initialAspect="4:3"
        onCancel={() => {
          setCropModalOpen(false);
          setPendingCropFile(null);
          setCropTarget(null);
        }}
        onCropped={(file) => void handleCropComplete(file)}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Manage Markets — Pictures &amp; Market Days ({filteredMarkets.length})
          </h2>
          <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
            Upload a compressed picture (max 800KB) to Supabase Storage or paste an image link directly. Updates save straight to Supabase and refresh live everywhere.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            disabled={refreshingList || saving || processingImg}
            onClick={() => void handleManualRefresh()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#F5F5F5] dark:bg-[#141414] border border-[#D4AF37]/60 px-2.5 py-1 text-xs font-bold text-[#0A0A0A] dark:text-white cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#D4AF37] ${refreshingList ? 'animate-spin' : ''}`} />
            {refreshingList ? 'Refreshing...' : 'Refresh'}
          </button>
          <span className="rounded-md bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] px-2.5 py-1 text-xs font-mono font-bold">
            {markets.length} TOTAL MARKETS
          </span>
        </div>
      </div>

      {errMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171] flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errMsg}</span>
        </div>
      )}
      {msg && (
        <div className="rounded-xl border border-[#16A34A] bg-[#16A34A]/15 px-4 py-3 text-sm font-bold text-[#15803D] dark:text-emerald-300 flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {(processingImg || saving) && statusLabel && (
        <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
          <Loader2 className="h-4 w-4 text-[#D4AF37] animate-spin shrink-0" />
          <span>{statusLabel}</span>
        </div>
      )}

      {/* Search + City Filter */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="h-4 w-4 text-[#333333]/60 dark:text-[#F5F5F5]/60 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search market name, city, LGA, or address..."
            className="pl-9 h-10 text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SE_CITY_FILTERS.map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => setCityFilter(city)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                cityFilter === city
                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
                  : 'bg-[#F5F5F5] dark:bg-[#1a1a1a] text-[#333333] dark:text-[#F5F5F5] border border-[#333333]/15 dark:border-[#333333]'
              }`}
            >
              {city}
            </button>
          ))}
        </div>
      </div>

      {/* Market List */}
      <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
        {filteredMarkets.length === 0 ? (
          <p className="py-6 text-sm text-[#333333] dark:text-[#F5F5F5]">
            No markets match your current filter.
          </p>
        ) : (
          filteredMarkets.map((m) => {
            const isEditing = editingMarketId === m.id;
            const isCoreMarket = CORE_FIVE_MARKET_ORDER.has(m.id);
            const city = resolveMarketCity(m);
            const sched = getMarketScheduleSummary(m);
            const galleryCount = Array.isArray(m.gallery)
              ? m.gallery.filter(Boolean).length
              : 0;
            const hasCover = Boolean((m.image || m.imageUrl || m.coverImage || '').trim());

            return (
              <div key={m.id} className="py-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-16 w-20 sm:h-18 sm:w-24 rounded-xl overflow-hidden shrink-0 border border-[#D4AF37]/40">
                      <MarketCoverVisual market={m} compact />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                          {m.name}
                        </p>
                        {isCoreMarket && (
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-extrabold bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60">
                            KEY MARKET
                          </span>
                        )}
                        {sched.isDaily ? (
                          <span className="rounded px-2 py-0.5 text-[10px] font-extrabold bg-[#16A34A] text-white">
                            OPEN TODAY • EVERYDAY
                          </span>
                        ) : (
                          <span className="rounded px-2 py-0.5 text-[10px] font-extrabold bg-[#D4AF37]/20 text-[#926819] dark:text-[#D4AF37] border border-[#D4AF37]/40">
                            {sched.daysSummaryLabel.toUpperCase()} • NEXT:{' '}
                            {sched.nextDateFormatted}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#333333] dark:text-[#F5F5F5] flex items-center gap-1 flex-wrap">
                        <MapPin className="h-3 w-3 text-[#D4AF37] shrink-0" />
                        <span>
                          {m.town || resolveMarketTown(m)}, {m.lga}, {m.state} — {m.address || m.location}
                        </span>
                      </p>
                      <p className="text-[11px] font-semibold text-[#666666] dark:text-neutral-400">
                        Picture:{' '}
                        <span
                          className={
                            hasCover
                              ? 'text-[#16A34A] dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {hasCover
                            ? 'Real picture saved in Supabase'
                            : 'Default picture by AI'}
                        </span>{' '}
                        · Gallery: {galleryCount}/4
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditor(m)}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37] text-xs font-extrabold cursor-pointer hover:bg-[#1a1a1a]"
                    >
                      {isEditing ? (
                        <>
                          <X className="h-3.5 w-3.5" /> Close
                        </>
                      ) : (
                        <>
                          <Pencil className="h-3.5 w-3.5 text-[#D4AF37]" /> Edit
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Editor */}
                {isEditing && (
                  <div className="rounded-2xl border-2 border-[#D4AF37] bg-[#F5F5F5] dark:bg-[#0A0A0A] p-4 sm:p-5 space-y-5">
                    {/* 1. Market Cover Picture + Gallery */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                      {/* Cover Picture */}
                      <div className="lg:col-span-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] uppercase tracking-wide">
                            Market Picture
                          </label>
                          <span className="text-[11px] font-semibold text-[#666666] dark:text-neutral-400">
                            Max 800KB • Supabase
                          </span>
                        </div>

                        {!draftImage.trim() ? (
                          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                            Default picture by AI - Upload real picture or paste link below
                          </div>
                        ) : (
                          <div className="rounded-lg border border-[#16A34A]/40 bg-[#16A34A]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#15803D] dark:text-emerald-300">
                            Real picture active (Saved in Supabase)
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={processingImg || saving}
                          onClick={() => triggerFilePick({ kind: 'cover' })}
                          className="group relative block w-full aspect-[4/3] rounded-xl overflow-hidden border-2 border-[#D4AF37] cursor-pointer text-left"
                          aria-label={`Tap to replace or change picture for ${m.name}`}
                        >
                          <MarketCoverVisual
                            market={{
                              ...m,
                              name: draftName || m.name,
                              state: draftState,
                              lga: draftLga,
                              location: draftLocation,
                              marketDay: draftDays[0] || m.marketDay,
                              image: draftImage,
                            }}
                          />
                          {(processingImg || saving) ? (
                            <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center gap-2 p-3 text-center">
                              <Loader2 className="h-6 w-6 text-[#D4AF37] animate-spin" />
                              <span className="text-xs font-extrabold text-white">
                                {statusLabel || 'Saving to Supabase...'}
                              </span>
                            </div>
                          ) : (
                            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center p-2">
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-extrabold text-[#0A0A0A] text-center">
                                <Camera className="h-3.5 w-3.5 shrink-0" />
                                {draftImage
                                  ? 'Tap to Change Real Picture'
                                  : 'Tap to Upload Real Picture'}
                              </span>
                            </div>
                          )}
                        </button>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={processingImg || saving}
                            onClick={() => triggerFilePick({ kind: 'cover' })}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            {processingImg ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            {processingImg
                              ? 'Uploading...'
                              : draftImage
                                ? 'Change Picture'
                                : 'Upload Real Picture'}
                          </button>

                          {draftImage && (
                            <button
                              type="button"
                              disabled={processingImg || saving}
                              onClick={() => {
                                setDraftImage('');
                                setDraftImageLink('');
                              }}
                              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#DC2626] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Revert to AI Default
                            </button>
                          )}
                        </div>

                        {/* Paste Image Link directly */}
                        <div className="rounded-xl border border-[#D4AF37]/50 bg-white dark:bg-[#141414] p-3 space-y-2">
                          <label
                            htmlFor={`paste-image-link-${m.id}`}
                            className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] uppercase tracking-wide"
                          >
                            <Link2 className="h-3.5 w-3.5 text-[#D4AF37]" />
                            Paste Image Link
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <Input
                              id={`paste-image-link-${m.id}`}
                              type="url"
                              value={draftImageLink}
                              onChange={(e) => setDraftImageLink(e.target.value)}
                              placeholder="https://i.ibb.co/..."
                              disabled={processingImg || saving}
                              className="h-9 text-xs flex-1"
                            />
                            <button
                              type="button"
                              disabled={processingImg || saving || !draftImageLink.trim()}
                              onClick={() => void handleSavePastedLink(m)}
                              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
                            >
                              {saving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              {saving ? 'Saving...' : 'Save Link'}
                            </button>
                          </div>
                          <p className="text-[10px] text-[#666666] dark:text-neutral-400">
                            Paste an external link (e.g. https://i.ibb.co/...) to save directly as image_url without uploading a file.
                          </p>
                        </div>
                      </div>

                      {/* Market Gallery (Up to 4 pictures) */}
                      <div className="lg:col-span-7 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] uppercase tracking-wide">
                            Market Gallery ({draftGallery.length}/4 Pictures)
                          </label>
                          <span className="text-[11px] font-semibold text-[#666666] dark:text-neutral-400">
                            Gallery / Camera + Crop (Max 800KB)
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {[0, 1, 2, 3].map((slotIdx) => {
                            const pic = draftGallery[slotIdx] || '';
                            return (
                              <div
                                key={slotIdx}
                                className="rounded-xl border border-[#333333]/20 dark:border-[#333333] bg-white dark:bg-[#141414] overflow-hidden flex flex-col"
                              >
                                <button
                                  type="button"
                                  disabled={processingImg || saving}
                                  onClick={() =>
                                    triggerFilePick({
                                      kind: 'gallery',
                                      slotIndex: slotIdx,
                                    })
                                  }
                                  className="relative aspect-square w-full bg-[#121212] flex flex-col items-center justify-center text-center cursor-pointer overflow-hidden"
                                >
                                  {pic ? (
                                    <img
                                      src={pic}
                                      alt={`${m.name} gallery ${slotIdx + 1}`}
                                      referrerPolicy="no-referrer"
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <div className="p-2 flex flex-col items-center gap-1 text-[#D4AF37]">
                                      <ImagePlus className="h-5 w-5" />
                                      <span className="text-[10px] font-bold">
                                        Photo {slotIdx + 1}
                                      </span>
                                    </div>
                                  )}
                                </button>
                                <div className="flex items-center justify-between gap-1 p-1.5 border-t border-[#333333]/10 dark:border-[#333333]">
                                  <button
                                    type="button"
                                    disabled={processingImg || saving}
                                    onClick={() =>
                                      triggerFilePick({
                                        kind: 'gallery',
                                        slotIndex: slotIdx,
                                      })
                                    }
                                    className="flex-1 text-[10px] font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] py-1 rounded bg-[#D4AF37]/25 hover:bg-[#D4AF37]/40 cursor-pointer"
                                  >
                                    {pic ? 'Change' : 'Upload'}
                                  </button>
                                  {pic && (
                                    <button
                                      type="button"
                                      disabled={processingImg || saving}
                                      onClick={() =>
                                        setDraftGallery((prev) =>
                                          prev.filter((_, i) => i !== slotIdx)
                                        )
                                      }
                                      className="p-1 rounded bg-[#DC2626] text-white cursor-pointer"
                                      aria-label={`Delete gallery picture ${slotIdx + 1}`}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* 2. Market Days Checkboxes */}
                    <div className="rounded-xl border border-[#D4AF37]/40 bg-white dark:bg-[#121212] p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] uppercase tracking-wide flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#D4AF37]" />
                          Market Days (Tick one, multiple, or EVERYDAY / DAILY)
                        </label>
                        {draftSchedulePreview.isDaily ? (
                          <span className="rounded px-2 py-0.5 text-[10px] font-extrabold bg-[#16A34A] text-white">
                            Preview: OPEN TODAY • EVERYDAY
                          </span>
                        ) : (
                          <span className="rounded px-2 py-0.5 text-[10px] font-extrabold bg-[#D4AF37] text-[#0A0A0A]">
                            Preview: {draftSchedulePreview.daysSummaryLabel.toUpperCase()} • NEXT:{' '}
                            {draftSchedulePreview.nextDateFormatted}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <label
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-extrabold cursor-pointer select-none ${
                            draftIsDaily
                              ? 'bg-[#16A34A] text-white border-[#16A34A]'
                              : 'bg-[#F5F5F5] dark:bg-[#1a1a1a] text-[#0A0A0A] dark:text-white border-[#333333]/25 dark:border-[#333333]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={draftIsDaily}
                            onChange={(e) => handleToggleDaily(e.target.checked)}
                            className="accent-white"
                          />
                          EVERYDAY / DAILY
                        </label>

                        {MARKET_DAYS.map((day) => {
                          const checked = draftIsDaily || draftDays.includes(day);
                          return (
                            <label
                              key={day}
                              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-extrabold cursor-pointer select-none ${
                                checked
                                  ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#D4AF37]'
                                  : 'bg-[#F5F5F5] dark:bg-[#1a1a1a] text-[#0A0A0A] dark:text-white border-[#333333]/25 dark:border-[#333333]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleDay(day)}
                                className="accent-[#0A0A0A]"
                              />
                              {day}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3. Name, Town, State, LGA, Address, Coordinates */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Market Name
                        </label>
                        <Input
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          placeholder="e.g. Eke Awka Market"
                          className="h-9 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Town (Compulsory)
                        </label>
                        <Input
                          value={draftTown}
                          onChange={(e) => setDraftTown(e.target.value)}
                          placeholder="e.g. Awka, Adazi-Nnukwu, Nibo"
                          className="h-9 text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          State
                        </label>
                        <select
                          aria-label="Market State"
                          value={draftState}
                          onChange={(e) => {
                            const st = e.target.value as SEState;
                            setDraftState(st);
                            setDraftLga(STATE_LGAS[st][0]);
                          }}
                          className="w-full h-9 rounded-lg border border-[#333333]/30 bg-white dark:bg-[#141414] px-2 text-xs text-[#0A0A0A] dark:text-white"
                        >
                          {SE_STATES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          LGA
                        </label>
                        <select
                          aria-label="Market LGA"
                          value={draftLga}
                          onChange={(e) => setDraftLga(e.target.value)}
                          className="w-full h-9 rounded-lg border border-[#333333]/30 bg-white dark:bg-[#141414] px-2 text-xs text-[#0A0A0A] dark:text-white"
                        >
                          {STATE_LGAS[draftState].map((lga) => (
                            <option key={lga} value={lga}>
                              {lga}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Street Address / Landmark
                        </label>
                        <Input
                          value={draftAddress}
                          onChange={(e) => {
                            setDraftAddress(e.target.value);
                            setDraftLocation(e.target.value);
                          }}
                          placeholder="e.g. Zik Avenue, Awka"
                          className="h-9 text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Latitude (optional)
                        </label>
                        <Input
                          type="number"
                          step="any"
                          value={draftLat}
                          onChange={(e) => setDraftLat(e.target.value)}
                          placeholder="e.g. 6.2105"
                          className="h-9 text-xs font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Longitude (optional)
                        </label>
                        <Input
                          type="number"
                          step="any"
                          value={draftLng}
                          onChange={(e) => setDraftLng(e.target.value)}
                          placeholder="e.g. 7.0719"
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                    </div>

                    {/* Footer Save */}
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={saving || processingImg}
                        onClick={() => setEditingMarketId(null)}
                        className="h-10 px-4 rounded-lg border border-[#333333]/30 dark:border-[#333333] text-xs font-bold text-[#333333] dark:text-neutral-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <Button
                        size="sm"
                        disabled={saving || processingImg}
                        onClick={() => void handleSaveMarket(m)}
                      >
                        {saving ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        {saving ? 'Saving...' : 'Save Market Changes'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </Card>
  );
};
