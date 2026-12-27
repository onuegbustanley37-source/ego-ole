import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { InstallInstructionsModal } from './InstallAppSection';

const INSTALL_BANNER_DISMISS_KEY = 'ego_ole_install_banner_dismissed_until';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function isBannerDismissedRecently(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(INSTALL_BANNER_DISMISS_KEY);
    if (!raw) return false;
    const dismissedUntil = Number(raw);
    if (!Number.isFinite(dismissedUntil) || dismissedUntil <= Date.now()) {
      window.localStorage.removeItem(INSTALL_BANNER_DISMISS_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const HomePWAInstallBanner: React.FC = () => {
  const { isInstalled, isIOS, triggerInstallPrompt } = usePWAInstall();
  const { recordDownloadClick } = useMarket();
  const [dismissed, setDismissed] = useState<boolean>(() => isBannerDismissedRecently());
  const [showGuide, setShowGuide] = useState(false);

  // Automatically hide if already installed, running in standalone mode, or dismissed within 7 days
  if (isInstalled || dismissed) {
    return null;
  }

  const handleInstallClick = async () => {
    void recordDownloadClick({ source: isIOS ? 'ios_guide' : 'install_button' });
    const result = await triggerInstallPrompt();
    if (result === 'unavailable') {
      setShowGuide(true);
    }
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      window.localStorage.setItem(
        INSTALL_BANNER_DISMISS_KEY,
        String(Date.now() + SEVEN_DAYS_MS)
      );
    } catch {
      // ignore storage failure
    }
    setDismissed(true);
  };

  return (
    <>
      <div
        data-testid="home-pwa-install-banner"
        className="mt-2 sm:mt-2.5 w-full rounded-xl border-2 border-[#B38B1D] bg-gradient-to-r from-[#D4AF37] via-[#F2D26B] to-[#D4AF37] text-[#0A0A0A] shadow-md overflow-hidden"
      >
        <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 sm:px-4 sm:py-2.5">
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] rounded-lg"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-[#0A0A0A] text-[#D4AF37] flex items-center justify-center shrink-0 shadow-sm">
                <Download className="h-4 w-4 sm:h-4.5 sm:w-4.5 stroke-[2.5]" />
              </span>
              <span className="min-w-0 block">
                <span className="block text-xs sm:text-sm font-black text-[#0A0A0A] leading-tight truncate">
                  Install EGO OLE App
                </span>
                <span className="block text-[10px] sm:text-xs font-bold text-[#0A0A0A]/85 leading-tight truncate">
                  Add to your phone home screen
                </span>
              </span>
            </div>

            <span className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#0A0A0A] text-[#D4AF37] px-2.5 py-1.5 text-[10px] sm:text-xs font-extrabold whitespace-nowrap shadow-sm">
              <Smartphone className="h-3.5 w-3.5 shrink-0" />
              <span>Install</span>
            </span>
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install banner"
            title="Hide for 7 days"
            className="shrink-0 h-7 w-7 rounded-lg flex items-center justify-center text-[#0A0A0A]/75 hover:text-[#0A0A0A] hover:bg-[#0A0A0A]/10 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <InstallInstructionsModal
        open={showGuide}
        onOpenChange={setShowGuide}
        isIOS={isIOS}
      />
    </>
  );
};
