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
import { SE_CITY_FILTERS, SE_STATES, STATE_LGAS } from '../data/igboMarkets';
import { useMarket } from '../context/MarketContext';
import { SECityFilter, SEState } from '../types/market';
import { AlertsDialog } from './AlertsDialog';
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
import { Button } from './ui/button';

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg
    viewBox="0 0 448 512"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" />
  </svg>
);

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    theme,
    toggleTheme,
    selectedCity,
    setSelectedCity,
    selectedState,
    setSelectedState,
    selectedLga,
    setSelectedLga,
    todayMarketDay,
    unreadNotificationCount,
    unreadExpiryAlertCount,
    visibleNotifications,
    isNotificationRead,
    cartCount,
    setCartDrawerOpen,
    activeActorId,
    currentVendor,
    currentBuyer,
    activeAdminAccount,
    isAdmin,
    adverts,
    adminViewMode,
    setAdminViewMode,
    openBuyerSignIn,
    openVendorLogin,
    signOutUser,
    refreshLiveData,
  } = useMarket();

  const pendingAdvertCount = isAdmin
    ? adverts.filter((ad) => ad.status === 'pending').length
    : 0;

  const location = useLocation();
  const navigate = useNavigate();
  const isHomePage = location.pathname === '/';
  const availableLgas = selectedState === 'All' ? [] : STATE_LGAS[selectedState];

  const [headerQuery, setHeaderQuery] = useState('');
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [isChatExpanded, setIsChatExpanded] = useState(true);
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
    // Show full Ego Chat pill for 4 seconds on page load
    const timer = window.setTimeout(() => {
      setIsChatExpanded(false);
    }, 4000);

    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 220);
      // Immediately collapse when user scrolls
      if (window.scrollY > 0) {
        setIsChatExpanded(false);
      }
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const locationShortLabel =
    selectedCity !== 'All SE'
      ? selectedCity
      : selectedLga !== 'All'
        ? selectedLga
        : selectedState === 'All'
          ? isHomePage
            ? 'Awka'
            : 'All SE'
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
      label: 'Profile',
      icon: UserCheck,
      matchPaths: ['/profile', '/vendor'],
    },
  ];

  const hasPlanExpiringInFeed = visibleNotifications.some(
    (n) => n.type === 'plan_expiring' && !isNotificationRead(n)
  );
  const totalUnread = unreadNotificationCount + (hasPlanExpiringInFeed ? 0 : unreadExpiryAlertCount);

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-150 pb-[64px] lg:pb-0 ${
        isHomePage
          ? 'bg-[#0A0A0A] text-[#FFFFFF]'
          : 'bg-[#FFFFFF] text-[#0A0A0A] dark:bg-[#0A0A0A] dark:text-[#FFFFFF]'
      }`}
    >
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

      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-[#242424] bg-[#0A0A0A]/95 backdrop-blur-md text-[#FFFFFF]">
        {isHomePage ? (
          /* Home Page Header: NO logo. Left: Location. Right: Bell, Cart, Sign In/Profile */
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setLocationPickerOpen((prev) => !prev)}
              aria-expanded={locationPickerOpen}
              aria-label="Change market location"
              data-testid="home-header-location-btn"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-lg bg-[#141414] border border-[#2C2C2C] hover:border-[#D4AF37] text-sm font-semibold text-[#FFFFFF] transition-colors cursor-pointer shrink-0"
            >
              <MapPin className="h-4 w-4 text-[#D4AF37] shrink-0" />
              <span className="truncate max-w-[140px]">{locationShortLabel}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-[#D4AF37] shrink-0 transition-transform duration-150 ${
                  locationPickerOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                to="/notifications"
                aria-label={`Open notifications (${totalUnread} unread)`}
                className="relative flex h-10 w-10 items-center justify-center rounded-lg bg-[#141414] border border-[#2C2C2C] text-[#D4AF37] hover:border-[#D4AF37] transition-colors shrink-0"
              >
                <Bell className="h-4.5 w-4.5" />
                {totalUnread > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#DC2626] border border-[#0A0A0A] px-1 text-[10px] font-mono font-bold text-[#FFFFFF]">
                    {totalUnread}
                  </span>
                )}
              </Link>

              <button
                type="button"
                onClick={() => setCartDrawerOpen(true)}
                aria-label="Open market cart"
                className="relative flex h-10 w-10 items-center justify-center rounded-lg bg-[#141414] border border-[#2C2C2C] text-[#D4AF37] hover:border-[#D4AF37] transition-colors cursor-pointer shrink-0"
              >
                <ShoppingCart className="h-4.5 w-4.5" />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#D4AF37] border border-[#0A0A0A] px-1 text-[10px] font-mono font-bold text-[#0A0A0A]">
                    {cartCount}
                  </span>
                )}
              </button>

              {currentVendor ? (
                <Link
                  to="/vendor/dashboard"
                  title={`${currentVendor.brandName} (${currentVendor.phone})`}
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#E5C251] text-xs font-bold whitespace-nowrap transition-colors shrink-0"
                >
                  <UserCheck className="h-4 w-4 shrink-0" />
                  <span>Profile</span>
                </Link>
              ) : isAdmin || activeAdminAccount ? (
                <Link
                  to="/ego-ole-owner-2026"
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#E5C251] text-xs font-bold whitespace-nowrap transition-colors shrink-0"
                >
                  <Shield className="h-4 w-4 shrink-0" />
                  <span>Admin</span>
                </Link>
              ) : currentBuyer || activeActorId ? (
                <Link
                  to="/profile"
                  title={currentBuyer ? `${currentBuyer.name} (${currentBuyer.phone})` : 'Profile'}
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg bg-[#141414] border border-[#D4AF37]/60 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] text-xs font-bold whitespace-nowrap transition-colors shrink-0"
                >
                  <UserCheck className="h-4 w-4 shrink-0" />
                  <span className="max-w-[90px] truncate">{currentBuyer?.name || 'Profile'}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={openBuyerSignIn}
                  className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#E5C251] text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0"
                >
                  <LogIn className="h-3.5 w-3.5 shrink-0" />
                  <span>Sign In</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Primary Row for Secondary Pages */}
            <div className="mx-auto flex h-12 sm:h-14 max-w-7xl items-center justify-between gap-1 sm:gap-2 md:gap-3 px-1.5 sm:px-6">
              <Link
                to="/"
                aria-label="EGO OLE Home"
                className="flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-full"
              >
                <BrandLogo sizeClass="h-7 w-7 md:h-9 md:w-9 shrink-0" />
              </Link>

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

              <form onSubmit={handleHeaderSearch} className="hidden md:flex flex-1 max-w-sm items-center relative">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#D4AF37]" />
                <input
                  type="search"
                  aria-label="Search prices, products, or stalls"
                  value={headerQuery}
                  onChange={(e) => setHeaderQuery(e.target.value)}
                  placeholder="Search garri, yam, stalls..."
                  className="h-9 w-full rounded-lg border border-[#333333] bg-[#161616] pl-8 pr-3 text-xs text-[#FFFFFF] placeholder:text-[#FFFFFF]/55 focus:border-[#D4AF37] focus:outline-none"
                />
              </form>

              <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setLocationPickerOpen((prev) => !prev)}
                  aria-expanded={locationPickerOpen}
                  aria-label="Change market location"
                  className="inline-flex items-center gap-0.5 sm:gap-1 h-7 md:h-9 px-1 sm:px-2 rounded-lg border border-[#333333] bg-[#161616] text-[#FFFFFF] hover:border-[#D4AF37] text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer max-w-[48px] sm:max-w-[112px] shrink-0"
                >
                  <MapPin className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#D4AF37] shrink-0" />
                  <span className="truncate">{locationShortLabel}</span>
                  <ChevronDown className="hidden sm:inline h-3 w-3 text-[#FFFFFF]/70 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(true)}
                  aria-label="Open market cart"
                  className="relative flex h-7 w-7 md:h-9 md:w-9 items-center justify-center rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 transition-colors cursor-pointer shrink-0"
                >
                  <ShoppingCart className="h-3.5 w-3.5 md:h-4 md:w-4" />
                  {cartCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0A0A0A] border border-[#D4AF37] px-1 text-[10px] font-mono font-bold text-[#D4AF37]">
                      {cartCount}
                    </span>
                  )}
                </button>

                <Link
                  to="/notifications"
                  aria-label={`Open notifications (${totalUnread} unread)`}
                  className="relative flex h-7 w-7 md:h-9 md:w-9 items-center justify-center rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 transition-colors cursor-pointer shrink-0"
                >
                  <Bell className="h-3.5 w-3.5 md:h-4 md:w-4" />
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
                  className="hidden sm:flex h-8 w-8 md:h-9 md:w-9 items-center justify-center rounded-lg bg-[#161616] border border-[#333333] text-[#D4AF37] hover:border-[#D4AF37] transition-colors cursor-pointer shrink-0"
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
                  className="inline-flex items-center justify-center gap-1 h-7 w-7 md:h-9 md:w-auto md:px-2 xl:px-2.5 rounded-lg bg-[#161616] border border-[#333333] text-[#D4AF37] hover:border-[#D4AF37] text-[10px] sm:text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${checkingUpdate ? 'animate-spin' : ''}`} />
                  <span className="hidden md:inline xl:hidden">Update</span>
                  <span className="hidden xl:inline">Refresh / Check for Update</span>
                </button>

                {currentVendor ? (
                  <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                    {isAdmin && (
                      <Link
                        to="/ego-ole-owner-2026?tab=adverts&subtab=pending"
                        className="relative inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-[10px] sm:text-xs font-extrabold whitespace-nowrap transition-colors"
                      >
                        <Shield className="h-3.5 w-3.5 shrink-0" />
                        <span>Admin</span>
                        {pendingAdvertCount > 0 && (
                          <span className="rounded-full bg-[#DC2626] text-[#FFFFFF] px-1.5 py-0.5 text-[10px] font-black leading-none">
                            {pendingAdvertCount}
                          </span>
                        )}
                      </Link>
                    )}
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
                      to={pendingAdvertCount > 0 ? '/ego-ole-owner-2026?tab=adverts&subtab=pending' : '/ego-ole-owner-2026'}
                      className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-[10px] sm:text-xs font-extrabold whitespace-nowrap transition-colors"
                    >
                      <Shield className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden sm:inline">Admin Dashboard</span>
                      <span className="sm:hidden">Owner</span>
                      {pendingAdvertCount > 0 && (
                        <span className="rounded-full bg-[#DC2626] text-[#FFFFFF] px-1.5 py-0.5 text-[10px] font-black leading-none">
                          {pendingAdvertCount}
                        </span>
                      )}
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
                  <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={openBuyerSignIn}
                      className="inline-flex items-center gap-1 h-7 md:h-9 px-1 sm:px-2.5 rounded-lg border border-[#D4AF37]/60 bg-[#161616] text-[#FFFFFF] hover:border-[#D4AF37] hover:text-[#D4AF37] text-[10px] sm:text-xs font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0"
                    >
                      <LogIn className="hidden sm:inline h-3.5 w-3.5 shrink-0" />
                      <span className="hidden sm:inline">Buyer Sign In</span>
                      <span className="sm:hidden">Sign In</span>
                    </button>
                    <button
                      type="button"
                      onClick={openVendorLogin}
                      className="inline-flex items-center gap-1 h-7 md:h-9 px-1.5 sm:px-2.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-[10px] sm:text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors shrink-0"
                    >
                      <Store className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                      <span className="hidden md:inline">Vendor Login - For Sellers</span>
                      <span className="md:hidden">Vendor</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Mobile Sticky Search Row on Secondary Pages */}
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
          </>
        )}

        {/* Collapsible Location Selector Drawer */}
        {locationPickerOpen && (
          <div className="border-t border-[#242424] bg-[#111111] px-4 sm:px-6 py-3">
            <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#D4AF37] flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  Location:
                </span>
                <select
                  aria-label="Select South East City"
                  value={selectedCity}
                  onChange={(e) => {
                    const nextCity = e.target.value as SECityFilter;
                    setSelectedCity(nextCity);
                    if (nextCity !== 'All SE') setSelectedState('All');
                  }}
                  className="h-9 rounded-lg border border-[#333333] bg-[#0A0A0A] px-2.5 text-xs font-semibold text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                >
                  {SE_CITY_FILTERS.map((city) => (
                    <option key={city} value={city}>
                      {city === 'All SE' ? 'All South East' : city}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Select Southeast State"
                  value={selectedState}
                  onChange={(e) => {
                    setSelectedCity('All SE');
                    setSelectedState(e.target.value as SEState | 'All');
                  }}
                  className="h-9 rounded-lg border border-[#333333] bg-[#0A0A0A] px-2.5 text-xs font-semibold text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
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
      <main className="flex-1 w-full overflow-x-hidden">{children}</main>

      {/* Footer */}
      {isHomePage ? (
        <footer className="border-t border-[#262626] bg-[#0A0A0A] text-[#FFFFFF] py-7 mt-8">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col items-center gap-4 text-center">
            <nav
              aria-label="Footer"
              className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 text-sm font-medium text-[#E5E5E5]"
            >
              <Link to="/prices" className="hover:text-[#D4AF37] transition-colors whitespace-nowrap">
                Prices
              </Link>
              <Link to="/stalls" className="hover:text-[#D4AF37] transition-colors whitespace-nowrap">
                Stalls
              </Link>
              <Link to="/markets" className="hover:text-[#D4AF37] transition-colors whitespace-nowrap">
                Markets
              </Link>
              <Link to="/partners" className="hover:text-[#D4AF37] transition-colors whitespace-nowrap">
                Banking Partners
              </Link>
              <Link to="/terms" className="hover:text-[#D4AF37] transition-colors whitespace-nowrap">
                Terms
              </Link>
              <Link to="/privacy-policy" className="hover:text-[#D4AF37] transition-colors whitespace-nowrap">
                Privacy
              </Link>
            </nav>
            <p className="text-xs text-[#8C8C8C]">
              © {new Date().getFullYear()} EGO OLE
            </p>
          </div>
        </footer>
      ) : (
        <footer className="border-t border-[#333333] bg-[#0A0A0A] text-[#FFFFFF] py-6 mt-6">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col items-center justify-center gap-3 text-center">
            <div className="flex flex-col items-center justify-center gap-1.5 text-center">
              <Link to="/" aria-label="EGO OLE Home" className="rounded-full">
                <BrandLogo sizeClass="w-12 h-12" />
              </Link>
              <p className="market-cycle-text text-[10px] text-[#D4AF37]">
                EKE • ORIE • AFOR • NKWO
              </p>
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
              <Link to="/advertise" className="hover:text-[#D4AF37] transition-colors font-semibold text-[#D4AF37]">
                Advertise With Us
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
            </div>

            <div className="text-xs text-[#9CA3AF] pt-2 border-t border-[#222222] w-full max-w-md mx-auto space-y-1">
              <p>
                <a
                  href="mailto:info@egooleapp.com.ng"
                  className="text-[#D4AF37] hover:underline font-semibold"
                >
                  info@egooleapp.com.ng
                </a>
              </p>
              <p className="flex items-center justify-center gap-2">
                <Link to="/terms" className="hover:text-[#FFFFFF] transition-colors">
                  Terms
                </Link>
                <span>•</span>
                <Link to="/privacy-policy" className="hover:text-[#FFFFFF] transition-colors">
                  Privacy
                </Link>
                <span>•</span>
                <Link to="/refund-policy" className="hover:text-[#FFFFFF] transition-colors">
                  Refund Policy
                </Link>
              </p>
            </div>
          </div>
        </footer>
      )}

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

      {/* Floating WhatsApp Button (Bottom Left, Auto-Collapsing Ego Chat Pill) */}
      <a
        href="https://wa.me/2349116586105"
        target="_blank"
        rel="noreferrer"
        aria-label="Chat with EGO OLE on WhatsApp"
        title="Chat on WhatsApp - 0911 658 6105"
        className={`fixed bottom-[68px] lg:bottom-6 left-3 sm:left-4 lg:left-6 z-40 flex items-center select-none transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] ${
          isChatExpanded
            ? 'h-11 sm:h-12 pl-1.5 pr-3.5 sm:pr-4 py-1 gap-2 sm:gap-2.5 rounded-full bg-[#FFFFFF] text-[#0A0A0A] shadow-xl border border-black/10 max-w-[250px]'
            : 'h-10 w-10 sm:h-11 sm:w-11 justify-center rounded-full bg-[#25D366] text-[#FFFFFF] shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 hover:bg-[#25D366]/90'
        }`}
      >
        {isChatExpanded ? (
          <>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-[#25D366] text-[#FFFFFF] shrink-0 shadow-sm">
              <WhatsAppIcon className="h-4.5 w-4.5 sm:h-5 sm:w-5 text-white" />
            </span>
            <span className="flex flex-col text-left leading-tight overflow-hidden">
              <span className="text-xs sm:text-[13px] font-extrabold text-[#0A0A0A] tracking-tight">
                Ego Chat
              </span>
              <span className="text-[10px] text-gray-500 font-medium whitespace-nowrap">
                Chat with us on WhatsApp
              </span>
            </span>
          </>
        ) : (
          <WhatsAppIcon className="h-5 w-5 sm:h-5.5 sm:w-5.5 text-white" />
        )}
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
    </div>
  );
};
