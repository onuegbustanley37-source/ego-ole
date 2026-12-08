import React, { useState } from 'react';
import { Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Never show install prompt when already running in standalone PWA mode
  if (isInstalled) {
    return null;
  }

  // Native Chromium / Android / Desktop PWA Add-to-Home-Screen prompt only (no APK download)
  if (isInstallable) {
    return (
      <Button
        type="button"
        onClick={() => void install()}
        size="sm"
        className="h-8 sm:h-9 px-2.5 text-xs font-bold"
        title="Add EGO OLE to your Home Screen"
      >
        <Smartphone className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Add to Home</span>
        <span className="sm:hidden">Install</span>
      </Button>
    );
  }

  // iOS Safari Add to Home Screen guide
  if (isIOS) {
    return (
      <>
        <Button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          size="sm"
          className="h-8 sm:h-9 px-2.5 text-xs font-bold"
          title="Add EGO OLE to your iPhone or iPad Home Screen"
        >
          <Smartphone className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Add to Home</span>
          <span className="sm:hidden">Install</span>
        </Button>

        <Dialog open={showIOSGuide} onOpenChange={setShowIOSGuide}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add EGO OLE to Home Screen</DialogTitle>
              <DialogDescription>
                Install EGO OLE directly from Safari with no app store or file download required.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm text-[#333333] dark:text-[#F5F5F5]">
              <p>1. Tap the <strong>Share</strong> icon in your Safari toolbar.</p>
              <p>2. Scroll down and select <strong>Add to Home Screen</strong>.</p>
              <p>3. Tap <strong>Add</strong> to launch EGO OLE as a full-screen standalone app.</p>
            </div>
            <Button onClick={() => setShowIOSGuide(false)} className="w-full">
              Done
            </Button>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return null;
};
