import React, { useState } from 'react';
import { Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useMarket } from '../context/MarketContext';
import { InstallInstructionsModal } from './InstallAppSection';
import { Button } from './ui/button';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, triggerInstallPrompt } = usePWAInstall();
  const { recordDownloadClick } = useMarket();
  const [showGuide, setShowGuide] = useState(false);

  // Never show install prompt when already running in standalone PWA mode
  if (isInstalled) {
    return null;
  }

  // Keep header compact: only show in top bar when native prompt is ready or on iOS Safari
  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    void recordDownloadClick({ source: 'install_button' });
    const result = await triggerInstallPrompt();
    if (result === 'unavailable') {
      setShowGuide(true);
    }
  };

  return (
    <>
      <Button
        type="button"
        onClick={() => void handleClick()}
        size="sm"
        aria-label="Install EGO OLE App"
        className="h-7 w-7 sm:h-9 sm:w-auto px-0 sm:px-2.5 text-xs font-bold shrink-0"
        title="Install EGO OLE App - Free"
      >
        <Smartphone className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">Install App</span>
      </Button>

      <InstallInstructionsModal
        open={showGuide}
        onOpenChange={setShowGuide}
        isIOS={isIOS}
      />
    </>
  );
};
