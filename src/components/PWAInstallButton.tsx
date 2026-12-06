import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button onClick={install} size="sm">
        <Download className="h-3.5 w-3.5" />
        Install App
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button onClick={() => setShowIOSGuide(true)} size="sm">
          <Download className="h-3.5 w-3.5" />
          Install App
        </Button>

        <Dialog open={showIOSGuide} onOpenChange={setShowIOSGuide}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Install EGO OLE? on iPhone / iPad</DialogTitle>
              <DialogDescription>
                Add EGO OLE? to your home screen for instant market day alerts and offline price access.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm text-[#333333] dark:text-[#F5F5F5]">
              <p>1. Tap the <strong>Share</strong> icon in your Safari toolbar.</p>
              <p>2. Scroll down and select <strong>Add to Home Screen</strong>.</p>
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
