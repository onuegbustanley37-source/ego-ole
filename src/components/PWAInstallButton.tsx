import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useMarket } from '../context/MarketContext';
import { InstallInstructionsModal } from './InstallAppSection';
import { Button } from './ui/button';
import { cn } from '../lib/utils';

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className,
}) => {
  const {
    isInstalled,
    isIOS,
    isNativePromptSupported,
    triggerInstallPrompt,
  } = usePWAInstall();
  const { recordDownloadClick } = useMarket();
  const [showGuide, setShowGuide] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Never show install button when already installed or running in standalone mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    // 1. Always call native browser prompt() synchronously inside the click gesture first
    const result = await triggerInstallPrompt();
    if (result === 'installed' || result === 'dismissed') {
      setStatusNote(null);
      void recordDownloadClick({ source: 'install_button' });
      return;
    }

    // 2. Show manual instruction sheet ONLY on iOS Safari or genuinely unsupported browsers
    if (isIOS || !isNativePromptSupported) {
      void recordDownloadClick({ source: isIOS ? 'ios_guide' : 'manual' });
      setShowGuide(true);
      return;
    }

    // 3. On Android Chrome / Chromium before prompt event arrives: do NOT hijack with Got It modal
    void recordDownloadClick({ source: 'manual' });
    setStatusNote('Install prompt still loading — reload once if Chrome just updated.');
    window.setTimeout(() => {
      setStatusNote(null);
    }, 4500);
  };

  if (variant === 'banner') {
    return (
      <>
        <div className={cn('mx-auto max-w-7xl px-3 sm:px-6 space-y-1', className)}>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#D4AF37]/45 bg-[#121212] px-2.5 py-1 sm:px-3.5 sm:py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt="EGO OLE"
                className="h-6 w-6 rounded-md border border-[#D4AF37]/50 bg-[#0A0A0A] object-contain shrink-0"
              />
              <p className="text-[11px] sm:text-xs font-semibold text-[#F5F5F5] truncate">
                Get <span className="font-bold text-[#D4AF37]">EGO OLE</span> on your home screen
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleClick()}
              data-testid="home-install-app-btn"
              aria-label="Install EGO OLE App"
              className="inline-flex h-7 sm:h-7.5 shrink-0 items-center justify-center gap-1 rounded-md bg-[#D4AF37] hover:bg-[#E8C15A] active:scale-[0.98] px-2.5 sm:px-3 text-[11px] sm:text-xs font-extrabold text-[#0A0A0A] whitespace-nowrap transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 shrink-0 stroke-[2.5]" aria-hidden="true" />
              <span>Install App</span>
            </button>
          </div>
          {statusNote && (
            <p role="status" className="text-center text-[10.5px] font-medium text-[#E5C251]">
              {statusNote}
            </p>
          )}
        </div>

        {(isIOS || !isNativePromptSupported) && (
          <InstallInstructionsModal
            open={showGuide}
            onOpenChange={setShowGuide}
            isIOS={isIOS}
          />
        )}
      </>
    );
  }

  return (
    <>
      <div className="relative shrink-0">
        <Button
          type="button"
          onClick={() => void handleClick()}
          size="sm"
          aria-label="Install EGO OLE App"
          data-testid="header-install-app-btn"
          className={cn(
            'h-8 md:h-9 px-2 sm:px-2.5 gap-1 rounded-lg text-[10.5px] sm:text-xs font-extrabold shrink-0 whitespace-nowrap bg-[#D4AF37] hover:bg-[#E8C15A] text-[#0A0A0A] shadow-sm cursor-pointer',
            className
          )}
          title="Install EGO OLE App - Add to Home Screen"
        >
          <Download className="h-3.5 w-3.5 shrink-0 stroke-[2.4]" aria-hidden="true" />
          <span className="hidden sm:inline">Install App</span>
          <span className="sm:hidden">Install</span>
        </Button>

        {statusNote && (
          <div
            role="status"
            className="absolute right-0 top-full mt-1.5 z-50 w-56 rounded-lg border border-[#D4AF37]/60 bg-[#1B1B1B] px-2.5 py-1.5 text-[10.5px] font-medium text-[#F5F5F5] shadow-lg"
          >
            {statusNote}
          </div>
        )}
      </div>

      {(isIOS || !isNativePromptSupported) && (
        <InstallInstructionsModal
          open={showGuide}
          onOpenChange={setShowGuide}
          isIOS={isIOS}
        />
      )}
    </>
  );
};
