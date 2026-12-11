import React from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  MessageCircle,
  MoreVertical,
  Share,
  ShieldCheck,
  ShoppingBag,
  Store,
  WifiOff,
} from 'lucide-react';
import { InstallAppSection } from '../components/InstallAppSection';

export const DownloadPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-5xl px-3 sm:px-6 py-6 sm:py-10 space-y-6 pb-20">
      {/* Main Install Hero + 3-Step Visual Guide */}
      <InstallAppSection variant="page" />

      {/* iPhone Safari vs Android Chrome Instructions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border-2 border-[#D4AF37]/50 bg-[#FFFFFF] dark:bg-[#111111] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="h-10 w-10 rounded-xl bg-[#D4AF37] text-[#0A0A0A] flex items-center justify-center shrink-0">
              <MoreVertical className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Android (Chrome)
              </h2>
              <p className="text-xs text-[#555555] dark:text-[#CBD5E1]">
                Instant Home Screen install — no APK download
              </p>
            </div>
          </div>
          <ol className="space-y-2 text-xs sm:text-sm text-[#222222] dark:text-[#E5E7EB] list-decimal list-inside">
            <li>Open <strong>www.egooleapp.com.ng</strong> in Google Chrome.</li>
            <li>Tap <strong>INSTALL EGO OLE APP - FREE</strong> above, or tap Menu (3 dots) in Chrome.</li>
            <li>Tap <strong>Add to Home Screen / Install App</strong> — Done, no warning.</li>
          </ol>
        </div>

        <div className="rounded-2xl border-2 border-[#D4AF37]/50 bg-[#FFFFFF] dark:bg-[#111111] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="h-10 w-10 rounded-xl bg-[#0B1D3A] text-[#D4AF37] border border-[#D4AF37] flex items-center justify-center shrink-0">
              <Share className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                iPhone &amp; iPad (Safari)
              </h2>
              <p className="text-xs text-[#555555] dark:text-[#CBD5E1]">
                Opens full-screen just like an App Store app
              </p>
            </div>
          </div>
          <ol className="space-y-2 text-xs sm:text-sm text-[#222222] dark:text-[#E5E7EB] list-decimal list-inside">
            <li>Open <strong>www.egooleapp.com.ng</strong> in Safari.</li>
            <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
            <li>Scroll and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
          </ol>
        </div>
      </div>

      {/* Benefits Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-[#333333]/25 dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#141414] p-4 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-[#25D366] shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Zero Unknown Source Warning
            </p>
            <p className="text-[11px] text-[#555555] dark:text-[#CBD5E1] mt-0.5">
              Verified Progressive Web App installed directly by your browser. No risky APK files.
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-[#333333]/25 dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#141414] p-4 flex items-start gap-3">
          <WifiOff className="h-5 w-5 text-[#D4AF37] shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Fast &amp; Offline Browsing
            </p>
            <p className="text-[11px] text-[#555555] dark:text-[#CBD5E1] mt-0.5">
              Homepage, markets, and product prices cache cleanly so pages open rapidly even with poor network.
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-[#333333]/25 dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#141414] p-4 flex items-start gap-3">
          <Store className="h-5 w-5 text-[#D4AF37] shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Always Live Seller &amp; Market Data
            </p>
            <p className="text-[11px] text-[#555555] dark:text-[#CBD5E1] mt-0.5">
              Vendor Login, stall updates, and live Naira prices stay synced with Supabase in real time.
            </p>
          </div>
        </div>
      </div>

      {/* Quick Actions Preserving All Key Flows */}
      <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#0A0A0A] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/prices"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold hover:bg-[#E8C15A] transition-colors"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span>SHOP NOW</span>
          </Link>
          <Link
            to="/markets"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-[#D4AF37]/60 bg-[#161616] text-[#FFFFFF] text-xs font-bold hover:border-[#D4AF37] transition-colors"
          >
            <Calendar className="h-4 w-4 text-[#D4AF37] shrink-0" />
            <span>Markets</span>
          </Link>
          <Link
            to="/vendor/dashboard"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-[#D4AF37]/60 bg-[#161616] text-[#D4AF37] text-xs font-bold hover:bg-[#D4AF37]/15 transition-colors"
          >
            <Store className="h-4 w-4 shrink-0" />
            <span>Vendor Login - For Sellers</span>
          </Link>
        </div>

        <a
          href="https://wa.me/2349116586105?text=Hello%20EGO%20OLE%2C%20I%20need%20help%20installing%20the%20app"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#25D366] text-[#FFFFFF] text-xs font-extrabold hover:bg-[#25D366]/90 transition-colors"
        >
          <MessageCircle className="h-4 w-4 shrink-0" />
          <span>WhatsApp Help - 0911 658 6105</span>
        </a>
      </div>
    </div>
  );
};
