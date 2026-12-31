import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  Globe,
  MoreVertical,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useMarket } from '../context/MarketContext';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

export const INSTALL_FALLBACK_INSTRUCTION =
  'Tap Chrome menu ⋮ then tap Install app / Add to Home screen.';

interface InstallInstructionsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isIOS?: boolean;
}

export const InstallInstructionsModal: React.FC<InstallInstructionsModalProps> = ({
  open,
  onOpenChange,
  isIOS = false,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-2 border-[#D4AF37] bg-[#0B1D3A] text-[#FFFFFF] max-w-md p-4 sm:p-6">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="EGO OLE App Icon"
              className="h-11 w-11 rounded-xl border border-[#D4AF37]/60 bg-[#0A0A0A] object-contain shrink-0"
            />
            <div>
              <DialogTitle className="text-base sm:text-lg font-extrabold text-[#FFFFFF]">
                Install EGO OLE App
              </DialogTitle>
              <DialogDescription className="text-xs text-[#E8C15A] font-semibold">
                Add to your phone home screen • Safe &amp; Free
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 mt-1">
          <div className="rounded-xl border border-[#D4AF37] bg-[#0A0A0A]/85 p-3.5 text-xs sm:text-sm leading-relaxed text-[#FFFFFF] font-bold">
            {isIOS
              ? 'Tap Share in Safari, then tap Add to Home Screen.'
              : INSTALL_FALLBACK_INSTRUCTION}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div
              className={`rounded-xl border p-3 space-y-1.5 ${
                !isIOS
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                  : 'border-[#FFFFFF]/20 bg-[#0A0A0A]/55'
              }`}
            >
              <p className="font-extrabold text-[#D4AF37] flex items-center gap-1.5">
                <MoreVertical className="h-3.5 w-3.5 shrink-0" />
                Android (Chrome)
              </p>
              <ol className="list-decimal list-inside space-y-1 text-[#F5F5F5]/95 leading-snug">
                <li>
                  Tap Chrome menu <strong>⋮</strong> at top-right.
                </li>
                <li>
                  Tap <strong>Install app / Add to Home screen</strong>.
                </li>
                <li>
                  Tap <strong>Install</strong> to confirm.
                </li>
              </ol>
            </div>

            <div
              className={`rounded-xl border p-3 space-y-1.5 ${
                isIOS
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                  : 'border-[#FFFFFF]/20 bg-[#0A0A0A]/55'
              }`}
            >
              <p className="font-extrabold text-[#D4AF37] flex items-center gap-1.5">
                <Share className="h-3.5 w-3.5 shrink-0" />
                iPhone (Safari)
              </p>
              <ol className="list-decimal list-inside space-y-1 text-[#F5F5F5]/95 leading-snug">
                <li>
                  Tap <strong>Share</strong> at the bottom of Safari.
                </li>
                <li>
                  Tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> at top-right.
                </li>
              </ol>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 mt-2">
          <Button
            type="button"
            onClick={() => onOpenChange(false)}
            className="w-full min-h-[42px] bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#E8C15A] font-extrabold"
          >
            Got It
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

interface InstallAppButtonProps {
  className?: string;
}

export const InstallAppPrimaryButton: React.FC<InstallAppButtonProps> = ({ className = '' }) => {
  const { isInstalled, isIOS, isNativePromptSupported, triggerInstallPrompt } = usePWAInstall();
  const { recordDownloadClick } = useMarket();
  const [guideOpen, setGuideOpen] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const handleInstallClick = async () => {
    const result = await triggerInstallPrompt();
    if (result === 'installed' || result === 'dismissed') {
      setStatusNote(null);
      void recordDownloadClick({ source: 'install_button' });
      return;
    }
    if (isIOS || !isNativePromptSupported) {
      void recordDownloadClick({ source: isIOS ? 'ios_guide' : 'manual' });
      setGuideOpen(true);
      return;
    }
    void recordDownloadClick({ source: 'manual' });
    setStatusNote('Install prompt still loading — reload once if Chrome just updated.');
    window.setTimeout(() => {
      setStatusNote(null);
    }, 4500);
  };

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <div className="flex flex-col items-stretch sm:items-start gap-1.5">
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          data-testid="install-ego-ole-cta"
          className={`inline-flex items-center justify-center gap-2.5 min-h-[52px] px-6 py-3 rounded-xl bg-[#D4AF37] hover:bg-[#E8C15A] active:scale-[0.99] text-[#0A0A0A] font-black text-sm sm:text-base tracking-wide shadow-[0_6px_24px_rgba(212,175,55,0.35)] border border-[#E8C15A] transition-all cursor-pointer ${className}`}
        >
          <Download className="h-5 w-5 shrink-0 stroke-[2.5]" />
          <span>INSTALL EGO OLE APP - FREE</span>
        </button>
        {statusNote && (
          <p role="status" className="text-[11px] font-medium text-[#E5C251]">
            {statusNote}
          </p>
        )}
      </div>

      {(isIOS || !isNativePromptSupported) && (
        <InstallInstructionsModal
          open={guideOpen}
          onOpenChange={setGuideOpen}
          isIOS={isIOS}
        />
      )}
    </>
  );
};

interface InstallAppSectionProps {
  variant?: 'homepage' | 'page';
}

export const InstallAppSection: React.FC<InstallAppSectionProps> = ({ variant = 'homepage' }) => {
  const { isInstalled } = usePWAInstall();

  const steps = [
    {
      stepNumber: 'Step 1',
      title: 'Open www.egooleapp.com.ng in Chrome',
      detail: 'Visit www.egooleapp.com.ng in Chrome (Android) or Safari (iPhone). No Play Store needed.',
      icon: Globe,
    },
    {
      stepNumber: 'Step 2',
      title: 'Tap INSTALL EGO OLE APP',
      detail: 'Tap the gold INSTALL EGO OLE APP button above or your browser install prompt.',
      icon: Smartphone,
    },
    {
      stepNumber: 'Step 3',
      title: 'Tap Install / Add to Home Screen - Done, no warning.',
      detail: 'EGO OLE saves straight to your phone home screen. Safe, fast, zero Unknown source warning.',
      icon: CheckCircle2,
    },
  ];

  return (
    <section
      id="how-to-install"
      aria-label="Install EGO OLE App"
      className={variant === 'homepage' ? 'mx-auto max-w-7xl px-3 sm:px-6' : 'w-full'}
    >
      <div className="rounded-2xl border-2 border-[#D4AF37] bg-[#0B1D3A] text-[#FFFFFF] overflow-hidden shadow-xl">
        {/* Top Install Hero Strip */}
        <div className="p-4 sm:p-6 bg-gradient-to-br from-[#0B1D3A] via-[#0E2447] to-[#0A0A0A] border-b border-[#D4AF37]/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/logo.png"
              alt="EGO OLE Basket Logo"
              className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border-2 border-[#D4AF37] bg-[#0A0A0A] object-contain shrink-0 shadow-md"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-[#D4AF37] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0A0A0A]">
                  <Sparkles className="h-3 w-3" />
                  Official Web App
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#25D366]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  Safe Browser Install • No APK • No Warning
                </span>
              </div>
              <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#FFFFFF]">
                Put EGO <span className="text-[#D4AF37]">OLE</span> on Your Home Screen
              </h2>
              <p className="text-xs sm:text-sm text-[#E5E7EB]">
                Check South East market prices faster &amp; browse markets and products even offline.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <InstallAppPrimaryButton className="w-full sm:w-auto" />
            {variant === 'homepage' && (
              <Link
                to="/download"
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl border border-[#D4AF37]/60 bg-[#0A0A0A]/60 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 whitespace-nowrap transition-colors"
              >
                Full Install Guide →
              </Link>
            )}
          </div>
        </div>

        {/* 3-Step Visual How-to-Install Guide */}
        <div className="p-4 sm:p-6 bg-[#0A0A0A]/75 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-wider text-[#D4AF37]">
              How to Install in 3 Easy Steps
            </h3>
            <span className="text-[11px] text-[#E5E7EB]/80 font-medium">
              {isInstalled
                ? 'Running in App Mode'
                : 'Works on Android Chrome & iPhone Safari'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {steps.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.stepNumber}
                  className="rounded-xl border border-[#D4AF37]/35 bg-[#0F172A]/90 p-3.5 sm:p-4 flex items-start gap-3"
                >
                  <div className="flex flex-col items-center gap-1 shrink-0">
                    <div className="h-11 w-11 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/60 flex items-center justify-center text-[#D4AF37]">
                      {idx === 1 ? (
                        <img
                          src="/pwa-192x192.png"
                          alt="EGO OLE Icon"
                          className="h-7 w-7 rounded-full object-contain"
                        />
                      ) : (
                        <Icon className="h-5 w-5" />
                      )}
                    </div>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <span className="inline-block font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                      {item.stepNumber}
                    </span>
                    <p className="text-xs sm:text-sm font-extrabold text-[#FFFFFF] leading-snug">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[#CBD5E1] leading-snug">
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
