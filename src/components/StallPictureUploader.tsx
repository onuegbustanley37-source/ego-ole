import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, Check, ImagePlus, RefreshCw, Save } from 'lucide-react';
import { formatUploadErrorMessage, processStallImageFile } from '../lib/imageUpload';
import { MarketImage, StallProfileAvatar } from './MarketImage';
import { Button } from './ui/button';

interface StallPictureUploaderProps {
  stallName: string;
  coverImage: string;
  profileImage: string;
  savedCoverImage?: string;
  savedProfileImage?: string;
  pictureHidden?: boolean;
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
  stallName,
  coverImage,
  profileImage,
  savedCoverImage = '',
  savedProfileImage = '',
  pictureHidden,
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

  const handleFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'cover' | 'profile'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setStatusMessage(null);
    setProcessingKind(kind);
    setProgressPercent(15);
    setProgressLabel('Preparing picture... 15%');

    try {
      const processed = await processStallImageFile(file, kind, (pct, stage) => {
        setProgressPercent(pct);
        setProgressLabel(`${stage} ${pct}%`);
      });

      if (kind === 'cover') {
        onChangeCover(processed);
      } else {
        onChangeProfile(processed);
      }

      setHasUnsavedPreview(true);
      setProgressPercent(null);
      setProgressLabel('');
    } catch (err) {
      setProgressPercent(null);
      setProgressLabel('');
      setErrorMsg(formatUploadErrorMessage(err));
    } finally {
      setProcessingKind(null);
    }
  };

  const handleSaveClick = async () => {
    if (!onSavePictures) {
      setErrorMsg(null);
      setStatusMessage(
        'Picture compressed! Enter your Stall Name, Vendor Name & Phone below, then tap Create Stall to upload and save.'
      );
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg('Network weak, try again on WiFi');
      return;
    }

    setErrorMsg(null);
    setStatusMessage(null);
    setSaving(true);
    let currentPct = 50;
    setProgressPercent(50);
    setProgressLabel('Uploading... 50%');

    stopUploadTimer();
    uploadTimerRef.current = window.setInterval(() => {
      currentPct = currentPct < 90 ? currentPct + 10 : 90;
      setProgressPercent(currentPct);
      setProgressLabel(`Uploading... ${currentPct}%`);
    }, 650);

    try {
      await onSavePictures(coverImage, profileImage);
      stopUploadTimer();
      setProgressPercent(100);
      setProgressLabel('Uploading... 100%');
      setHasUnsavedPreview(false);
      setStatusMessage('Picture saved and live on your stall.');
      window.setTimeout(() => {
        setProgressPercent(null);
        setProgressLabel('');
      }, 900);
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
      {pictureHidden && (
        <div className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626] dark:text-[#F87171]">
          Your previous picture was hidden by Admin. Please upload a clear stall picture.
        </div>
      )}

      {/* Current / Preview Cover Picture & Small Round Profile Picture */}
      <div className="w-full rounded-xl border border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A]">
        <div className="h-44 sm:h-52 w-full rounded-t-xl overflow-hidden bg-[#0A0A0A]">
          <MarketImage
            src={coverImage}
            alt={stallName || 'Stall Cover Picture'}
            className="w-full h-full"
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
                  ? 'Cover: Selected (not saved yet)'
                  : 'Cover: Saved'}{' '}
              ·{' '}
              {!profileImage
                ? 'Profile: No Picture Yet'
                : profileUnsaved
                  ? 'Profile: Selected (not saved yet)'
                  : 'Profile: Saved'}
            </p>
          </div>
        </div>
      </div>

      {/* Live Compression / Upload Progress Bar */}
      {progressPercent !== null && (
        <div className="rounded-lg border border-[#D9A441] bg-[#0A0A0A] text-[#FFFFFF] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
            <span className="text-[#D9A441]">{progressLabel || `Uploading... ${progressPercent}%`}</span>
            <span className="font-mono tabular-nums">{progressPercent}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#333333] overflow-hidden">
            <div
              className={`h-full rounded-full bg-[#D9A441] transition-all duration-300 ${getProgressWidthClass(
                progressPercent
              )}`}
            />
          </div>
        </div>
      )}

      {/* ALWAYS VISIBLE 2 BIG FULL-WIDTH STACKED BUTTONS (360px Mobile-First, Zero Overflow) */}
      <div className="w-full flex flex-col gap-3">
        {/* 1. [ Upload Cover Picture ] - Gold background, black text */}
        <label className="w-full min-h-[48px] px-4 py-3 rounded-lg bg-[#D9A441] hover:bg-[#D9A441]/90 active:scale-[0.99] text-[#0A0A0A] text-sm font-bold flex items-center justify-center gap-2 text-center cursor-pointer transition-all select-none">
          <input
            type="file"
            accept="image/jpeg,image/png,image/heic,image/heif,image/*"
            disabled={processingKind !== null || saving}
            onChange={(e) => handleFileSelected(e, 'cover')}
            className="sr-only"
          />
          {coverImage ? (
            <RefreshCw className="h-4 w-4 shrink-0" />
          ) : (
            <ImagePlus className="h-4 w-4 shrink-0" />
          )}
          <span>
            {processingKind === 'cover' ? 'Compressing Cover...' : 'Upload Cover Picture'}
          </span>
        </label>

        {/* 2. [ Upload Profile Picture ] - White background, black text */}
        <label className="w-full min-h-[48px] px-4 py-3 rounded-lg bg-[#FFFFFF] hover:bg-[#F5F5F5] active:scale-[0.99] text-[#0A0A0A] border-2 border-[#0A0A0A] dark:border-[#D9A441] text-sm font-bold flex items-center justify-center gap-2 text-center cursor-pointer transition-all select-none">
          <input
            type="file"
            accept="image/jpeg,image/png,image/heic,image/heif,image/*"
            disabled={processingKind !== null || saving}
            onChange={(e) => handleFileSelected(e, 'profile')}
            className="sr-only"
          />
          {profileImage ? (
            <RefreshCw className="h-4 w-4 shrink-0" />
          ) : (
            <Camera className="h-4 w-4 shrink-0" />
          )}
          <span>
            {processingKind === 'profile' ? 'Compressing Profile...' : 'Upload Profile Picture'}
          </span>
        </label>

        {/* Change Picture quick button when a saved picture already exists */}
        {(coverImage || profileImage) && !anyUnsaved && (
          <label className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#D9A441] hover:bg-[#D9A441]/90 text-[#0A0A0A] text-xs font-bold flex items-center justify-center gap-2 text-center cursor-pointer transition-all select-none">
            <input
              type="file"
              accept="image/jpeg,image/png,image/heic,image/heif,image/*"
              disabled={processingKind !== null || saving}
              onChange={(e) => handleFileSelected(e, 'cover')}
              className="sr-only"
            />
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            <span>Change Picture</span>
          </label>
        )}

        {/* Immediate [ Save Picture ] button whenever there is an unsaved picture */}
        {anyUnsaved && (
          <Button
            type="button"
            size="lg"
            disabled={saving || processingKind !== null}
            onClick={handleSaveClick}
            className="w-full min-h-[48px] font-bold"
          >
            <Save className="h-4 w-4 shrink-0" />
            <span>
              {saving ? progressLabel || 'Uploading... 50%' : 'Save Picture'}
            </span>
          </Button>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 text-xs font-bold text-[#DC2626] dark:text-[#F87171] bg-[#DC2626]/10 rounded-lg border border-[#DC2626] px-3 py-2.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMessage && (
        <p className="text-xs font-bold text-[#D9A441] flex items-center gap-1.5">
          <Check className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </p>
      )}
    </div>
  );
};
