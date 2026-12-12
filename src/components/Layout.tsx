import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUp,
  Bell,
  CalendarDays,
  ChevronDown,
  Home,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Moon,
  RefreshCw,
  Search,
  Shield,
  ShoppingCart,
  Store,
  Sun,
  Tag,
  UserCheck,
} from 'lucide-react';
import { SE_STATES, STATE_LGAS } from '../data/igboMarkets';
import { useMarket } from '../context/MarketContext';
import { SEState } from '../types/market';
import { AlertsDialog } from './AlertsDialog';
import { AppUpdateToast } from './AppUpdateToast';
import { AuthDialog } from './AuthDialog';
import { BrandLogo } from './BrandLogo';
import { CartDialog } from './CartDialog';
import { ensurePushServiceWorker } from '../lib/pushNotifications';
import {
  APP_VERSION,
  applyAppUpdateNow,
  checkForAppUpdate,
  clearAllAppCaches,
} from '../lib/appVersion';
import { OfflineIndicator } from './OfflineIndicator';
import { PlanPaymentModal } from './PlanPaymentModal';
import { PushPermissionModal } from './PushPermissionModal';
import { PWAInstallButton } from './PWAInstallButton';
import { Button } from './ui/button';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    theme,
    toggleTheme,
    selectedCity,
    selectedState,
    setSelectedState,
    selectedLga,
    setSelectedLga,
    todayMarketDay,
    unreadNotificationCount,
    unreadExpiryAlertCount,
    cartCount,
    setCartDrawerOpen,
    activeActorId,
    currentVendor,
    currentBuyer,
    activeAdminAccount,
    isAdmin,
    adminViewMode,
    setAdminViewMode,
    openBuyerSignIn,
    openVendorLogin,
    signOutUser,
    refreshLiveData,
  } = useMarket();

  const location = useLocation();
  const navigate = useNavigate();
  const availableLgas = selectedState === 'All' ? [] : STATE_LGAS[selectedState];

  const [headerQuery, setHeaderQuery] = useState('');
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatusMsg, setUpdateStatusMsg] = useState<string | null>(null);

  const handleManualCheckUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    setUpdateStatusMsg(null);
    try {
      await clearAllAppCaches();
      const [updateResult] = await Promise.all([
        checkForAppUpdate({ dispatchToast: false }),
        refreshLiveData().catch(() => undefined),
      ]);
      if (updateResult.updateAvailable) {
        setUpdateStatusMsg(`Updating to v${updateResult.version}...`);
        await applyAppUpdateNow();
        return;
      }
      setUpdateStatusMsg(`v${APP_VERSION} up to date • Live data synced`);
      window.setTimeout(() => {
        setUpdateStatusMsg(null);
      }, 4000);
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (location.pathname === '/prices') {
      setHeaderQuery(params.get('q') || '');
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    void ensurePushServiceWorker();
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 220);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const locationShortLabel =
    selectedCity !== 'All SE'
      ? selectedCity
      : selectedLga !== 'All'
        ? selectedLga
        : selectedState === 'All'
          ? 'All SE'
          : selectedState;

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = headerQuery.trim();
    navigate(q ? `/prices?q=${encodeURIComponent(q)}` : '/prices');
  };

  const navLinks = [
    { to: '/', label: 'Home' },
    { to: '/markets', label: 'Markets' },
    { to: '/prices', label: 'Prices' },
    { to: '/stalls', label: 'Stalls' },
    { to: '/partners', label: 'Partners' },
    { to: currentVendor ? '/vendor/dashboard' : '/profile', label: currentVendor ? 'My Stall' : 'Profile' },
  ];

  const profileOrStallTarget = currentVendor ? '/vendor/dashboard' : '/profile';

  const mobileTabs = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/markets', label: 'Markets', icon: CalendarDays },
    { to: '/prices', label: 'Prices', icon: Tag },
    { to: '/stalls', label: 'Stalls', icon: Store },
    {
      to: profileOrStallTarget,
      label: currentVendor ? 'My Stall' : 'Profile/Stall',
      icon: UserCheck,
      matchPaths: ['/profile', '/vendor'],
    },
  ];

  const totalUnread = unreadNotificationCount + unreadExpiryAlertCount;

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFFFF] text-[#0A0A0A] dark:bg-[#0A0A0A] dark:text-[#FFFFFF] transition-colors duration-150 pb-[60px] lg:pb-0">
      {isAdmin && adminViewMode !== 'admin' && (
        <div className="bg-[#D4AF37] text-[#0A0A0A] px-3 py-1.5 text-xs font-bold flex items-center justify-between z-50">
          <span className="truncate">
            Admin Preview: {adminViewMode === 'buyer' ? 'Buyer' : 'Vendor'}
          </span>
          <button
            type="button"
            onClick={() => {
              setAdminViewMode('admin');
              navigate('/ego-ole-owner-2026');
            }}
            className="bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#0A0A0A]/90 px-2.5 py-1 rounded text-[11px] font-bold transition-colors cursor-pointer shrink-0"
          >
            Admin Dashboard
          </button>
        </div>
      )}

      {/* Compact Sticky Header: Search + Location + Cart + Bell always visible on top while scrolling */}
      <header className="sticky top-0 z-40 border-b border-[#333333] bg-[#0A0A0A]/95 backdrop-blur-md text-[#FFFFFF]">
        {/* Primary Row */}
        <div className="mx-auto flex h-12 sm:h-14 max-w-7xl items-center justify-between gap-1.5 sm:gap-3 px-2.5 sm:px-6">
          {/* Brand Logo */}
          <Link
            to="/"
            aria-label="EGO OLE Home"
            className="flex items-center gap-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-full"
          >
            {location.pathname !== '/' && (
              <BrandLogo sizeClass="h-8 w-8 sm:h-9 sm:w-9 shrink-0" />
            )}
            <span className="text-xs sm:text-sm font-extrabold tracking-tight text-[#FFFFFF] whitespace-nowrap">
              EGO OLE
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <nav aria-label="Primary" className="hidden lg:flex items-center gap-5 text-sm font-medium shrink-0">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                    isActive
                      ? 'border-[#D4AF37] text-[#D4AF37] font-semibold'
                      : 'border-transparent text-[#FFFFFF] hover:text-[#D4AF37]'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          {/* Desktop Inline Search Bar */}
          <form onSubmit={handleHeaderSearch} className="hidden md:flex flex-1 max-w-sm items-center relative">
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#D4AF37]" />
            <input
              type="search"
              aria-label="Search prices, products, or stalls"
              value={headerQuery}
              onChange={(e) => setHeaderQuery(e.target.value)}
              placeholder="Search garri, tomatoes, stalls..."
              className="h-9 w-full rounded-lg border border-[#333333] bg-[#161616] pl-8 pr-3 text-xs text-[#FFFFFF] placeholder:text-[#FFFFFF]/55 focus:border-[#D4AF37] focus:outline-none"
            />
          </form>

          {/* Right Actions: Location + Cart + Bell + Theme + Auth/Role Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLocationPickerOpen((prev) => !prev)}
              aria-expanded={locationPickerOpen}
              aria-label="Change market location"
              className="inline-flex items-center gap-1 h-8 sm:h-9 px-1.5 sm:px-2 rounded-lg border border-[#333333] bg-[#161616] text-[#FFFFFF] hover:border-[#D4AF37] text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer max-w-[78px] sm:max-w-[112px]"
            >
              <MapPin className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#D4AF37] shrink-0" />
              <span className="truncate">{locationShortLabel}</span>
              <ChevronDown className="hidden sm:inline h-3 w-3 text-[#FFFFFF]/70 shrink-0" />
            </button>

            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label="Open market cart"
              className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 transition-colors cursor-pointer shrink-0"
            >
              <ShoppingCart className="h-4 w-4" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0A0A0A] border border-[#D4AF37] px-1 text-[10px] font-mono font-bold text-[#D4AF37]">
                  {cartCount}
                </span>
              )}
            </button>

            <Link
              to="/notifications"
              aria-label={`Open notifications (${totalUnread} unread)`}
              className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 transition-colors cursor-pointer shrink-0"
            >
              <Bell className="h-4 w-4" />
              {totalUnread > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] border border-[#0A0A0A] px-1 text-[10px] font-mono font-extrabold text-[#FFFFFF]">
                  {totalUnread}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="hidden xs:flex sm:flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-[#161616] border border-[#333333] text-[#D4AF37] hover:border-[#D4AF37] transition-colors cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                void handleManualCheckUpdate();
              }}
              disabled={checkingUpdate}
              title={`Refresh / Check for Update (v${APP_VERSION})`}
              aria-label="Refresh / Check for Update"
              className="inline-flex items-center gap-1 h-8 sm:h-9 px-1.5 sm:px-2 xl:px-2.5 rounded-lg bg-[#161616] border border-[#333333] text-[#D4AF37] hover:border-[#D4AF37] text-[10px] sm:text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${checkingUpdate ? 'animate-spin' : ''}`} />
              <span className="xl:hidden">Update</span>
              <span className="hidden xl:inline">Refresh / Check for Update</span>
            </button>

            {currentVendor ? (
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <Link
                  to="/vendor/dashboard"
                  title={`${currentVendor.brandName} (${currentVendor.phone})`}
                  className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-[10px] sm:text-xs font-extrabold whitespace-nowrap transition-colors"
                >
                  <Store className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                  <span>My Stall</span>
                </Link>
                <Link
                  to="/vendor/dashboard"
                  className="hidden md:inline-flex items-center gap-1 h-8 sm:h-9 px-2.5 rounded-lg border border-[#D4AF37] bg-[#161616] text-[#D4AF37] hover:bg-[#D4AF37]/15 text-xs font-bold whitespace-nowrap transition-colors"
                >
                  <span>Vendor Dashboard</span>
                </Link>
                <Button
                  size="sm"
                  onClick={signOutUser}
                  title={`Logout ${currentVendor.brandName}`}
                  className="h-8 sm:h-9 px-2 sm:px-2.5 text-[10px] sm:text-xs bg-[#161616] text-[#FFFFFF] border border-[#333333] hover:border-[#D4AF37]"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span>Logout</span>
                </Button>
              </div>
            ) : isAdmin || activeAdminAccount ? (
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <Link
                  to="/ego-ole-owner-2026"
                  className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-[10px] sm:text-xs font-extrabold whitespace-nowrap transition-colors"
                >
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">Admin Dashboard</span>
                  <span className="sm:hidden">Owner</span>
                </Link>
                <Button
                  size="sm"
                  onClick={signOutUser}
                  className="h-8 sm:h-9 px-2 sm:px-2.5 text-[10px] sm:text-xs bg-[#161616] text-[#FFFFFF] border border-[#333333] hover:border-[#D4AF37]"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span>Logout</span>
                </Button>
              </div>
            ) : currentBuyer || activeActorId ? (
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <Link
                  to="/profile"
                  title={currentBuyer ? `${currentBuyer.name} (${currentBuyer.phone})` : 'Buyer Profile'}
                  className="hidden sm:inline-flex items-center gap-1 h-8 sm:h-9 px-2.5 rounded-lg border border-[#333333] bg-[#161616] text-[#D4AF37] hover:border-[#D4AF37] text-xs font-bold whitespace-nowrap transition-colors"
                >
                  <UserCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[90px] truncate">{currentBuyer?.name || 'Buyer'}</span>
                </Link>
                <button
                  type="button"
                  onClick={openVendorLogin}
                  className="hidden sm:inline-flex items-center gap-1 h-8 sm:h-9 px-2.5 rounded-lg border border-[#D4AF37]/60 bg-[#161616] text-[#FFFFFF] hover:text-[#D4AF37] text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Store className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden lg:inline">Vendor Login - For Sellers</span>
                  <span className="lg:hidden">Vendor Login</span>
                </button>
                <Button
                  size="sm"
                  onClick={signOutUser}
                  className="h-8 sm:h-9 px-2 sm:px-2.5 text-[10px] sm:text-xs bg-[#161616] text-[#FFFFFF] border border-[#333333] hover:border-[#D4AF37]"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span>Sign Out</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={openBuyerSignIn}
                  className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg border border-[#D4AF37]/60 bg-[#161616] text-[#FFFFFF] hover:border-[#D4AF37] hover:text-[#D4AF37] text-[10px] sm:text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                >
                  <LogIn className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                  <span className="hidden sm:inline">Buyer Sign In</span>
                  <span className="sm:hidden">Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={openVendorLogin}
                  className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-[10px] sm:text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Store className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                  <span className="hidden md:inline">Vendor Login - For Sellers</span>
                  <span className="md:hidden">Vendor Login</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Sticky Search Row (keeps Search + Location pinned right under Cart/Bell while scrolling) */}
        <div className="md:hidden border-t border-[#222222] px-3 py-1.5 flex items-center gap-2">
          <form onSubmit={handleHeaderSearch} className="flex-1 relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#D4AF37]" />
            <input
              type="search"
              aria-label="Search prices, products, or stalls"
              value={headerQuery}
              onChange={(e) => setHeaderQuery(e.target.value)}
              placeholder="Search garri, yam, stalls..."
              className="h-8 w-full rounded-lg border border-[#333333] bg-[#161616] pl-8 pr-14 text-xs text-[#FFFFFF] placeholder:text-[#FFFFFF]/55 focus:border-[#D4AF37] focus:outline-none"
            />
            <button
              type="submit"
              className="absolute right-1 h-6 px-2 rounded bg-[#D4AF37] text-[#0A0A0A] text-[10px] font-extrabold cursor-pointer"
            >
              Go
            </button>
          </form>
          <Link
            to={`/markets?day=${todayMarketDay}`}
            className="shrink-0 rounded-md bg-[#161616] border border-[#D4AF37]/50 px-2 py-1 text-[10px] font-mono font-extrabold text-[#D4AF37]"
          >
            {todayMarketDay.toUpperCase()}
          </Link>
        </div>

        {/* Collapsible Location Selector Drawer */}
        {locationPickerOpen && (
          <div className="border-t border-[#333333] bg-[#141414] px-3 sm:px-6 py-2.5">
            <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-[#D4AF37] flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  Location:
                </span>
                <select
                  aria-label="Select Southeast State"
                  value={selectedState}
                  onChange={(e) => setSelectedState(e.target.value as SEState | 'All')}
                  className="h-8 rounded-md border border-[#333333] bg-[#0A0A0A] px-2.5 text-xs font-semibold text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                >
                  <option value="All">All SE States</option>
                  {SE_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st} State
                    </option>
                  ))}
                </select>

                {selectedState !== 'All' && (
                  <select
                    aria-label="Select Local Government Area"
                    value={selectedLga}
                    onChange={(e) => setSelectedLga(e.target.value)}
                    className="h-8 rounded-md border border-[#333333] bg-[#0A0A0A] px-2.5 text-xs font-medium text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                  >
                    <option value="All">
                      {`All ${selectedState} LGAs`}
                    </option>
                    {availableLgas.map((lga) => (
                      <option key={lga} value={lga}>
                        {lga}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center gap-3 text-[11px]">
                <span className="font-mono font-bold text-[#D4AF37]">
                  TODAY: {todayMarketDay.toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={() => setLocationPickerOpen(false)}
                  className="text-xs font-bold text-[#FFFFFF]/80 hover:text-[#D4AF37] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
        {updateStatusMsg && (
          <div className="border-t border-[#D4AF37]/40 bg-[#141414] px-3 py-1.5 text-center text-[11px] font-bold text-[#D4AF37]">
            {updateStatusMsg}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Compact Footer */}
      <footer className="border-t border-[#333333] bg-[#0A0A0A] text-[#FFFFFF] py-6 mt-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col items-center justify-center gap-3 text-center">
          <div className="flex items-center gap-3">
            <Link to="/" aria-label="EGO OLE? Home" className="rounded-full">
              <BrandLogo sizeClass="w-12 h-12" />
            </Link>
            <div className="text-left">
              <p className="text-sm font-extrabold text-[#FFFFFF]">EGO OLE?</p>
              <p className="market-cycle-text text-[10px] text-[#D4AF37]">
                EKE • ORIE • AFOR • NKWO
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[#F5F5F5]">
            <Link to="/prices" className="hover:text-[#D4AF37] transition-colors">
              Prices
            </Link>
            <Link to="/stalls" className="hover:text-[#D4AF37] transition-colors">
              Stalls
            </Link>
            <Link to="/markets" className="hover:text-[#D4AF37] transition-colors">
              Markets
            </Link>
            <Link to="/partners" className="hover:text-[#4ADE80] transition-colors font-semibold text-[#4ADE80]">
              Banking Partners
            </Link>
            <Link to="/notifications" className="hover:text-[#D4AF37] transition-colors">
              Notifications
            </Link>
            <Link to="/profile" className="hover:text-[#D4AF37] transition-colors">
              Profile
            </Link>
            <Link to="/vendor/dashboard" className="hover:text-[#D4AF37] transition-colors">
              My Stall
            </Link>
            <Link to="/terms" className="hover:text-[#D4AF37] transition-colors">
              Terms
            </Link>
            <Link to="/privacy-policy" className="hover:text-[#D4AF37] transition-colors">
              Privacy
            </Link>
            <Link to="/refund-policy" className="hover:text-[#D4AF37] transition-colors">
              Refund Policy
            </Link>
            <button
              type="button"
              onClick={() => {
                void handleManualCheckUpdate();
              }}
              disabled={checkingUpdate}
              className="inline-flex items-center gap-1 hover:text-[#D4AF37] transition-colors font-semibold text-[#D4AF37] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3 w-3 ${checkingUpdate ? 'animate-spin' : ''}`} />
              <span>Refresh / Check for Update (v{APP_VERSION})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="https://wa.me/2349116586105?text=Hello%20EGO%20OLE%2C%20I%20need%20help"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2 text-xs font-bold text-[#FFFFFF] hover:bg-[#25D366]/90 transition-colors"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>Chat on WhatsApp - 0911 658 6105</span>
            </a>
            <a
              href="mailto:support@egooleapp.com.ng"
              className="inline-flex items-center justify-center rounded-lg border border-[#16A34A]/60 px-3.5 py-2 text-xs font-semibold text-[#4ADE80] hover:bg-[#16A34A]/10 transition-colors"
            >
              support@egooleapp.com.ng
            </a>
          </div>

          <div className="text-[11px] text-[#9CA3AF] pt-2 border-t border-[#222222] w-full max-w-3xl space-y-1">
            <p>EGO OLE Ltd · RC Number: Pending Registration · Lagos, Nigeria</p>
            <p>
              <a href="mailto:support@egooleapp.com.ng" className="text-[#4ADE80] hover:underline">
                support@egooleapp.com.ng
              </a>{' '}
              ·{' '}
              <Link to="/terms" className="hover:text-[#FFFFFF] underline-offset-2 hover:underline">
                Terms
              </Link>{' '}
              ·{' '}
              <Link to="/privacy-policy" className="hover:text-[#FFFFFF] underline-offset-2 hover:underline">
                Privacy
              </Link>{' '}
              ·{' '}
              <Link to="/refund-policy" className="hover:text-[#FFFFFF] underline-offset-2 hover:underline">
                Refund Policy
              </Link>
            </p>
          </div>
        </div>
      </footer>

      {/* Always-Visible Mobile/Tablet Bottom Navigation Bar (5 Tabs) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[56px] border-t border-[#333333] bg-[#0A0A0A]/95 backdrop-blur-md text-[#FFFFFF] grid grid-cols-5"
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.matchPaths
            ? tab.matchPaths.some((p) => location.pathname.startsWith(p))
            : tab.to === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(tab.to);

          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-label={tab.label}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors px-1 ${
                isActive ? 'text-[#D4AF37]' : 'text-[#FFFFFF]/75 hover:text-[#FFFFFF]'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="whitespace-nowrap truncate max-w-full">{tab.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Floating WhatsApp Button (Bottom Left) */}
      <a
        href="https://wa.me/2349116586105"
        target="_blank"
        rel="noreferrer"
        aria-label="Chat with EGO OLE on WhatsApp"
        title="Chat on WhatsApp - 0911 658 6105"
        className="fixed bottom-[64px] lg:bottom-6 left-3 lg:left-6 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-[#25D366] text-[#FFFFFF] shadow-lg hover:bg-[#25D366]/90 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
      >
        <MessageCircle className="h-5 w-5" />
      </a>

      {/* Floating Back to Top Button (Bottom Right) */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          title="Back to top"
          className="fixed bottom-[64px] lg:bottom-6 right-3 lg:right-6 z-40 flex h-10 px-3 items-center justify-center gap-1 rounded-full bg-[#0A0A0A] text-[#D4AF37] border-2 border-[#D4AF37] shadow-lg hover:bg-[#D4AF37] hover:text-[#0A0A0A] text-[11px] font-extrabold transition-colors cursor-pointer"
        >
          <ArrowUp className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Top</span>
        </button>
      )}

      <AuthDialog />
      <PushPermissionModal />
      <PlanPaymentModal />
      <AlertsDialog />
      <CartDialog />
      <OfflineIndicator />
      <AppUpdateToast />
    </div>
  );
};
