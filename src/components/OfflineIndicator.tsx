import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-[120px] md:bottom-20 left-4 md:left-6 z-50 flex items-center gap-2 rounded-lg bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] shadow-lg border border-[#D4AF37]">
      <WifiOff className="h-3.5 w-3.5 text-[#D4AF37]" />
      <span>Offline Mode — Showing cached market prices</span>
    </div>
  );
};
