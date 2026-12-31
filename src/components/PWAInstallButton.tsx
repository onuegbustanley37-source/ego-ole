import React, { useState } from 'react';
import { CheckCircle2, Download } from 'lucide-react';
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
  const { isInstalled, justInstalled, isIOS, triggerInstallPrompt } = usePWAInstall();
  const { recordDownloadClick } = useMarket();
  const [showGuide, setShowGuide] = useState(false);

  // Brief confirmation immediately after successful install
  if (justInstalled) {
    if (variant === 'banner') {
      return (
        <div
          role="status"
          data-testid="pwa-install-confirmation"
          className={cn(
            'mx-auto max-w-7xl px-3 sm:px-6',
            className
          )}
        >
          <div className="flex items-center justify-center gap-1.5 rounded-lg border border-[#4ADE80]/50 bg-[#052E16]/85 px-3 py-1.5 text-[11px] sm:text-xs font-bold text-[#4ADE80]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>EGO OLE App installed! Open it anytime from your home screen.</span>
          </div>
        </div>
      );
    }
    return (
      <span
        role="status"
        data-testid="pwa-install-confirmation"
        className={cn(
          'inline-flex items-center gap-1 h-7 md:h-9 px-2 rounded-lg border border-[#4ADE80]/50 bg-[#052E16]/85 text-[10px] sm:text-xs font-bold text-[#4ADE80] shrink-0 whitespace-nowrap',
          className
        )}
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Installed</span>
      </span>
    );
  }

  // Never show install button when already installed or running in standalone mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    // Call native prompt immediately inside user gesture before any async work or tracking
    const result = await triggerInstallPrompt();
    void recordDownloadClick({ source: isIOS ? 'ios_guide' : result === 'unavailable' ? 'manual' : 'install_button' });
    if (result === 'unavailable') {
      setShowGuide(true);
    }
  };

  if (variant === 'banner') {
    return (
      <>
        <div className={cn('mx-auto max-w-7xl px-3 sm:px-6', className)}>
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
        </div>

        <InstallInstructionsModal
          open={showGuide}
          onOpenChange={setShowGuide}
          isIOS={isIOS}
        />
      </>
    );
  }

  return (
    <>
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

      <InstallInstructionsModal
        open={showGuide}
        onOpenChange={setShowGuide}
        isIOS={isIOS}
      />
    </>
  );
};
