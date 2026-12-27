import React, { useState } from 'react';
import { Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useMarket } from '../context/MarketContext';
import { InstallInstructionsModal } from './InstallAppSection';
import { Button } from './ui/button';

export const PWAInstallButton: React.FC = () => {
  const { isInstalled, isIOS, triggerInstallPrompt } = usePWAInstall();
  const { recordDownloadClick } = useMarket();
  const [showGuide, setShowGuide] = useState(false);

  // Never show install button when already installed or running in standalone mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    void recordDownloadClick({ source: isIOS ? 'ios_guide' : 'install_button' });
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
        className="h-7 md:h-9 px-1.5 sm:px-2.5 gap-1 text-[10px] sm:text-xs font-extrabold shrink-0 bg-[#D4AF37] hover:bg-[#E8C15A] text-[#0A0A0A]"
        title="Install EGO OLE App - Add to Home Screen"
      >
        <Smartphone className="h-3.5 w-3.5 shrink-0" />
        <span>Install</span>
      </Button>

      <InstallInstructionsModal
        open={showGuide}
        onOpenChange={setShowGuide}
        isIOS={isIOS}
      />
    </>
  );
};
