import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflinePricesBadge: React.FC<{ className?: string }> = ({ className = '' }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-lg bg-[#0A0A0A] px-2.5 py-1 text-[11px] font-bold text-[#FFFFFF] border border-[#D4AF37]/80 shadow-xs ${className}`.trim()}
    >
      <WifiOff className="h-3 w-3 text-[#D4AF37] shrink-0" />
      <span>Showing saved prices - Offline Mode</span>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[120px] md:bottom-20 left-4 md:left-6 z-50 flex items-center gap-2 rounded-lg bg-[#0A0A0A] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] shadow-lg border border-[#D4AF37]"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
      <span>Showing saved prices - Offline Mode</span>
    </div>
  );
};
