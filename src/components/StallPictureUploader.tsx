import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, Check, ImagePlus, Link2, Loader2, Lock, RefreshCw, Save } from 'lucide-react';
import {
  compressImageForStorageUpload,
  formatUploadErrorMessage,
} from '../lib/imageUpload';
import { BUYER_CANNOT_CHANGE_PICTURE_MSG } from '../lib/picturePermissions';
import {
  uploadProfileImageToStorage,
  uploadStallImageToStorage,
} from '../lib/supabase';
import {
  MarketImage,
  StallProfileAvatar,
  attachCoverCropToUrl,
  isCroppedStallCoverUrl,
} from './MarketImage';
import { CropResultMeta, ImageCropModal } from './ImageCropModal';
import { Button } from './ui/button';

interface StallPictureUploaderProps {
  stallId?: string;
  stallName: string;
  coverImage: string;
  profileImage: string;
  savedCoverImage?: string;
  savedProfileImage?: string;
  pictureHidden?: boolean;
  canEdit?: boolean;
  lockedMessage?: string;
  onChangeCover: (nextCover: string) => void;
  onChangeProfile: (nextProfile: string) => void;
  onSavePictures?: (cover: string, profile: string) => Promise<void>;
}

function getProgressWidthClass(percent: number): string {
  if (percent >= 98) return 'w-full';
  if (percent >= 88) return 'w-11/12';
  if (percent >= 75) return 'w-9/12';
  if (percent >= 62) return 'w-7/12';
  if (percent >= 48) return 'w-6/12';
  if (percent >= 34) return 'w-4/12';
  if (percent >= 20) return 'w-3/12';
  return 'w-2/12';
}

export const StallPictureUploader: React.FC<StallPictureUploaderProps> = ({
  stallId,
  stallName,
  coverImage,
  profileImage,
  savedCoverImage = '',
  savedProfileImage = '',
  pictureHidden,
  canEdit = true,
  lockedMessage = BUYER_CANNOT_CHANGE_PICTURE_MSG,
  onChangeCover,
  onChangeProfile,
  onSavePictures,
}) => {
  const [processingKind, setProcessingKind] = useState<'cover' | 'profile' | null>(null);
  const [saving, setSaving] = useState(false);
  const [progressPercent, setProgressPercent] = useState<number | null>(null);
  const [progressLabel, setProgressLabel] = useState<string>('');
  const [hasUnsavedPreview, setHasUnsavedPreview] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [coverUrlDraft, setCoverUrlDraft] = useState('');
  const [profileUrlDraft, setProfileUrlDraft] = useState('');
  const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null);
  const uploadTimerRef = useRef<number | null>(null);

  const coverUnsaved = Boolean(coverImage) && coverImage !== savedCoverImage;
  const profileUnsaved = Boolean(profileImage) && profileImage !== savedProfileImage;
  const anyUnsaved = hasUnsavedPreview || coverUnsaved || profileUnsaved;

  useEffect(() => {
    return () => {
      if (uploadTimerRef.current !== null) {
        window.clearInterval(uploadTimerRef.current);
      }
    };
  }, []);

  const stopUploadTimer = () => {
    if (uploadTimerRef.current !== null) {
      window.clearInterval(uploadTimerRef.current);
      uploadTimerRef.current = null;
    }
  };

  const uploadSelectedFile = async (
    file: File,
    kind: 'cover' | 'profile',
    cropMeta?: CropResultMeta
  ) => {
    setErrorMsg(null);
    setStatusMessage(null);
    setProcessingKind(kind);
    setProgressPercent(15);
    setProgressLabel('Compressing image... 15%');

    try {
      const compressed = await compressImageForStorageUpload(
        file,
        kind === 'cover' ? 'stall-cover' : 'stall-profile',
        (pct, stage) => {
          setProgressPercent(pct);
          setProgressLabel(`${stage} ${pct}%`);
        }
      );

      setProgressPercent(72);
      setProgressLabel(
        kind === 'cover'
          ? 'Uploading to Supabase Storage (stall-images)... 72%'
          : 'Uploading to Supabase Storage (profile-images)... 72%'
      );

      const entityKey = (stallId || stallName || 'stall').trim();
      const rawPublicUrl =
        kind === 'cover'
          ? await uploadStallImageToStorage(compressed.blob, entityKey, kind)
          : await uploadProfileImageToStorage(compressed.blob, entityKey, kind);

      const publicUrl =
        kind === 'cover' && cropMeta
          ? attachCoverCropToUrl(rawPublicUrl, cropMeta)
          : rawPublicUrl;

      const nextCover = kind === 'cover' ? publicUrl : coverImage;
      const nextProfile = kind === 'profile' ? publicUrl : profileImage;

      if (kind === 'cover') {
        onChangeCover(publicUrl);
      } else {
        onChangeProfile(publicUrl);
      }

      if (onSavePictures) {
        setProgressPercent(88);
        setProgressLabel('Saving URL to Supabase stalls table... 88%');
        await onSavePictures(nextCover, nextProfile);
        setProgressPercent(100);
        setProgressLabel('Saved Successfully 100%');
        setHasUnsavedPreview(false);
        setStatusMessage('Saved Successfully');
        window.setTimeout(() => {
          setProgressPercent(null);
          setProgressLabel('');
        }, 1200);
      } else {
        setHasUnsavedPreview(true);
        setProgressPercent(null);
        setProgressLabel('');
        setStatusMessage(
          'Uploaded to Supabase Storage! Fill Stall Name, Vendor Name & Phone below, then tap Create Stall to save.'
        );
      }
    } catch (err) {
      setProgressPercent(null);
      setProgressLabel('');
      setErrorMsg(formatUploadErrorMessage(err));
    } finally {
      setProcessingKind(null);
    }
  };

  const handleFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'cover' | 'profile'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!canEdit) {
      setErrorMsg(lockedMessage);
      return;
    }
    if (!file) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg('No internet connection. Please connect to upload to Supabase.');
      return;
    }

    if (kind === 'cover') {
      setErrorMsg(null);
      setStatusMessage(null);
      setPendingCoverFile(file);
      return;
    }

    await uploadSelectedFile(file, kind);
  };

  const handleCoverCropped = (croppedFile: File, cropMeta?: CropResultMeta) => {
    setPendingCoverFile(null);
    void uploadSelectedFile(croppedFile, 'cover', cropMeta);
  };

  const handlePasteLinkSave = async (kind: 'cover' | 'profile') => {
    if (!canEdit) {
      setErrorMsg(lockedMessage);
      return;
    }
    const raw = (kind === 'cover' ? coverUrlDraft : profileUrlDraft).trim();
    setErrorMsg(null);
    setStatusMessage(null);

    if (!/^https?:\/\/\S+/i.test(raw)) {
      setErrorMsg(
        `Please paste a valid ${kind === 'cover' ? 'Cover' : 'Profile'} Image Link starting with https:// or http://`
      );
      return;
    }

    const nextCover = kind === 'cover' ? raw : coverImage;
    const nextProfile = kind === 'profile' ? raw : profileImage;

    if (kind === 'cover') {
      onChangeCover(raw);
    } else {
      onChangeProfile(raw);
    }

    if (onSavePictures) {
      setSaving(true);
      setProgressPercent(70);
      setProgressLabel('Saving image link to Supabase... 70%');
      try {
        await onSavePictures(nextCover, nextProfile);
        setProgressPercent(100);
        setProgressLabel('Saved Successfully 100%');
        setHasUnsavedPreview(false);
        setStatusMessage('Saved Successfully');
        if (kind === 'cover') setCoverUrlDraft('');
        else setProfileUrlDraft('');
        window.setTimeout(() => {
          setProgressPercent(null);
          setProgressLabel('');
        }, 1200);
      } catch (err) {
        setProgressPercent(null);
        setProgressLabel('');
        setErrorMsg(formatUploadErrorMessage(err));
      } finally {
        setSaving(false);
      }
    } else {
      setHasUnsavedPreview(true);
      setStatusMessage(
        `${kind === 'cover' ? 'Cover' : 'Profile'} image link attached! Fill Stall Name, Vendor Name & Phone below, then tap Create Stall to save.`
      );
      if (kind === 'cover') setCoverUrlDraft('');
      else setProfileUrlDraft('');
    }
  };

  const handleSaveClick = async () => {
    if (!canEdit) {
      setErrorMsg(lockedMessage);
      return;
    }
    if (!onSavePictures) {
      setErrorMsg(null);
      setStatusMessage(
        'Enter your Stall Name, Vendor Name & Phone below, then tap Create Stall to save.'
      );
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg('No internet connection. Please connect to save to Supabase.');
      return;
    }

    setErrorMsg(null);
    setStatusMessage(null);
    setSaving(true);
    let currentPct = 50;
    setProgressPercent(50);
    setProgressLabel('Saving to Supabase... 50%');

    stopUploadTimer();
    uploadTimerRef.current = window.setInterval(() => {
      currentPct = currentPct < 90 ? currentPct + 10 : 90;
      setProgressPercent(currentPct);
      setProgressLabel(`Saving to Supabase... ${currentPct}%`);
    }, 650);

    try {
      await onSavePictures(coverImage, profileImage);
      stopUploadTimer();
      setProgressPercent(100);
      setProgressLabel('Saved Successfully 100%');
      setHasUnsavedPreview(false);
      setStatusMessage('Saved Successfully');
      window.setTimeout(() => {
        setProgressPercent(null);
        setProgressLabel('');
      }, 1200);
    } catch (err) {
      stopUploadTimer();
      setProgressPercent(null);
      setProgressLabel('');
      setErrorMsg(formatUploadErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-4">
      {!canEdit && (
        <div
          role="alert"
          className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-extrabold text-[#DC2626] dark:text-[#F87171] flex items-center gap-2"
        >
          <Lock className="h-4 w-4 shrink-0" />
          <span>{lockedMessage}</span>
        </div>
      )}
      {pictureHidden && (
        <div className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626] dark:text-[#F87171]">
          Your previous picture was hidden by Admin. Please upload a clear stall picture.
        </div>
      )}

      {/* Current / Preview Cover Picture & Small Round Profile Picture */}
      <div className="w-full rounded-xl border border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A]">
        <div className="aspect-[16/10] max-h-52 w-full rounded-t-xl overflow-hidden bg-[#0A0A0A]">
          <MarketImage
            src={coverImage}
            alt={stallName || 'Stall Cover Picture'}
            fitMode={isCroppedStallCoverUrl(coverImage) ? 'cover' : 'contain-blur'}
            className={
              isCroppedStallCoverUrl(coverImage)
                ? 'w-full h-full object-cover object-center'
                : 'w-full h-full'
            }
            fallbackLabel="No Picture Yet"
          />
        </div>

        <div className="p-3.5 sm:p-4 flex items-center gap-3 border-t border-[#F5F5F5] dark:border-[#333333]">
          <StallProfileAvatar
            src={profileImage}
            alt={stallName || 'Stall Profile'}
            sizeClass="h-14 w-14"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
              {stallName || 'My Stall'}
            </p>
            <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
              {!coverImage
                ? 'Cover: No Picture Yet'
                : coverUnsaved
                  ? 'Cover: Uploaded (tap Save Picture / Save Stall)'
                  : 'Cover: Saved'}{' '}
              ·{' '}
              {!profileImage
                ? 'Profile: No Picture Yet'
                : profileUnsaved
                  ? 'Profile: Uploaded (tap Save Picture / Save Stall)'
                  : 'Profile: Saved'}
            </p>
          </div>
        </div>
      </div>

      {/* Live Compression / Upload Progress Bar */}
      {progressPercent !== null && (
        <div className="rounded-lg border border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
            <span className="text-[#D4AF37] flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              {progressLabel || `Uploading... ${progressPercent}%`}
            </span>
            <span className="font-mono tabular-nums">{progressPercent}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#333333] overflow-hidden">
            <div
              className={`h-full rounded-full bg-[#D4AF37] transition-all duration-300 ${getProgressWidthClass(
                progressPercent
              )}`}
            />
          </div>
        </div>
      )}

      {/* ALWAYS VISIBLE 2 BIG FULL-WIDTH STACKED BUTTONS */}
      <div className="w-full flex flex-col gap-3">
        {/* 1. [ Upload Cover Picture ] */}
        <label
          className={`w-full min-h-[48px] px-4 py-3 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 active:scale-[0.99] text-[#0A0A0A] text-sm font-bold flex items-center justify-center gap-2 text-center transition-all select-none ${
            !canEdit || processingKind !== null || saving ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
          }`}
        >
          <input
            type="file"
            accept="image/jpeg,image/png,image/heic,image/heif,image/*"
            disabled={!canEdit || processingKind !== null || saving}
            onChange={(e) => handleFileSelected(e, 'cover')}
            className="sr-only"
          />
          {processingKind === 'cover' ? (
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          ) : coverImage ? (
            <RefreshCw className="h-4 w-4 shrink-0" />
          ) : (
            <ImagePlus className="h-4 w-4 shrink-0" />
          )}
          <span>
            {processingKind === 'cover' ? 'Uploading Cover...' : 'Upload Cover Picture'}
          </span>
        </label>

        {/* 2. [ Upload Profile Picture ] */}
        <label
          className={`w-full min-h-[48px] px-4 py-3 rounded-lg bg-[#FFFFFF] hover:bg-[#F5F5F5] active:scale-[0.99] text-[#0A0A0A] border-2 border-[#0A0A0A] dark:border-[#D4AF37] text-sm font-bold flex items-center justify-center gap-2 text-center transition-all select-none ${
            !canEdit || processingKind !== null || saving ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
          }`}
        >
          <input
            type="file"
            accept="image/jpeg,image/png,image/heic,image/heif,image/*"
            disabled={!canEdit || processingKind !== null || saving}
            onChange={(e) => handleFileSelected(e, 'profile')}
            className="sr-only"
          />
          {processingKind === 'profile' ? (
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          ) : profileImage ? (
            <RefreshCw className="h-4 w-4 shrink-0" />
          ) : (
            <Camera className="h-4 w-4 shrink-0" />
          )}
          <span>
            {processingKind === 'profile' ? 'Uploading Profile...' : 'Upload Profile Picture'}
          </span>
        </label>

        {/* Backup Paste Image Link Inputs (Cover & Profile) */}
        <div className="rounded-xl border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#141414] p-3 space-y-2.5">
          <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#D4AF37] flex items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
            Backup: Paste Image Link (optional)
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={coverUrlDraft}
              onChange={(e) => setCoverUrlDraft(e.target.value)}
              disabled={!canEdit || saving || processingKind !== null}
              placeholder="Paste Cover Image Link (https://...)"
              className="flex-1 h-9 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2.5 text-xs text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
            />
            <Button
              type="button"
              size="sm"
              disabled={!canEdit || saving || processingKind !== null || !coverUrlDraft.trim()}
              onClick={() => handlePasteLinkSave('cover')}
              className="h-9 px-3 bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-xs shrink-0"
            >
              Save Cover Link
            </Button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={profileUrlDraft}
              onChange={(e) => setProfileUrlDraft(e.target.value)}
              disabled={!canEdit || saving || processingKind !== null}
              placeholder="Paste Profile Image Link (https://...)"
              className="flex-1 h-9 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2.5 text-xs text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
            />
            <Button
              type="button"
              size="sm"
              disabled={!canEdit || saving || processingKind !== null || !profileUrlDraft.trim()}
              onClick={() => handlePasteLinkSave('profile')}
              className="h-9 px-3 bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] hover:bg-[#0A0A0A]/90 font-extrabold text-xs shrink-0"
            >
              Save Profile Link
            </Button>
          </div>
        </div>

        {/* Immediate [ Save Picture ] button whenever there is an unsaved picture */}
        {anyUnsaved && (
          <Button
            type="button"
            size="lg"
            disabled={saving || processingKind !== null}
            onClick={handleSaveClick}
            className="w-full min-h-[48px] font-bold"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <Save className="h-4 w-4 shrink-0" />}
            <span>
              {saving ? progressLabel || 'Saving to Supabase...' : 'Save Picture'}
            </span>
          </Button>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 text-xs font-bold text-[#DC2626] dark:text-[#F87171] bg-[#DC2626]/10 rounded-lg border border-[#DC2626] px-3 py-2.5 break-words"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMessage && (
        <p className="text-xs font-bold text-[#16A34A] dark:text-[#D4AF37] flex items-center gap-1.5">
          <Check className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </p>
      )}

      <ImageCropModal
        isOpen={Boolean(pendingCoverFile)}
        file={pendingCoverFile}
        title="Crop Stall Cover Picture"
        initialAspect="16:10"
        showSafeArea
        safeAreaLabel="Keep business name & logo inside"
        onCancel={() => setPendingCoverFile(null)}
        onCropped={handleCoverCropped}
      />
    </div>
  );
};
