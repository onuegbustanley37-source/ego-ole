/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { Button } from './components/ui/button';
import { MarketProvider, useMarket } from './context/MarketContext';
import { firebaseConfigError } from './lib/firebase';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminInviteAcceptPage } from './pages/AdminInviteAcceptPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { HomePage } from './pages/HomePage';
import { MarketDetailPage } from './pages/MarketDetailPage';
import { MarketsPage } from './pages/MarketsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PricesPage } from './pages/PricesPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { ProfileNotificationsPage } from './pages/ProfileNotificationsPage';
import { StallDetailPage } from './pages/StallDetailPage';
import { StallsPage } from './pages/StallsPage';
import { VendorDashboardPage } from './pages/VendorDashboardPage';

function VendorAutoRedirect() {
  const { authReady, currentVendor, activeAdminAccount } = useMarket();
  const location = useLocation();
  const navigate = useNavigate();
  const hasAutoDirectedRef = useRef(false);

  useEffect(() => {
    if (!authReady || hasAutoDirectedRef.current) return;
    hasAutoDirectedRef.current = true;

    if (
      currentVendor &&
      currentVendor.role === 'vendor' &&
      currentVendor.status === 'active' &&
      !activeAdminAccount &&
      (location.pathname === '/' ||
        location.pathname === '/vendor' ||
        location.pathname === '/vendor/login')
    ) {
      navigate('/vendor/dashboard', { replace: true });
    }
  }, [authReady, currentVendor, activeAdminAccount, location.pathname, navigate]);

  return null;
}

function FirebaseConfigErrorScreen({ message }: { message: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF] p-6">
      <div className="max-w-lg w-full rounded-2xl border-2 border-[#D9A441] bg-[#FFFFFF] dark:bg-[#111111] p-6 sm:p-8 space-y-4 shadow-lg">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="EGO OLE?" className="h-12 w-12 rounded-full border border-[#D9A441] object-contain bg-[#FFFFFF]" />
          <div>
            <p className="text-xs font-mono font-extrabold uppercase tracking-wider text-[#D9A441]">
              EGO OLE? Configuration Notice
            </p>
            <h1 className="text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Please check your Firebase configuration.
            </h1>
          </div>
        </div>
        <p className="text-sm text-[#333333] dark:text-[#F5F5F5] leading-relaxed break-words">
          {message}
        </p>
        <p className="text-xs text-[#333333]/80 dark:text-[#F5F5F5]/75">
          Required variables: VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID (plus optional VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID).
        </p>
        <Button onClick={() => window.location.reload()} className="w-full">
          Retry Connection
        </Button>
      </div>
    </div>
  );
}

export default function App() {
  if (firebaseConfigError) {
    return (
      <ErrorBoundary>
        <FirebaseConfigErrorScreen message={firebaseConfigError} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <MarketProvider>
        <BrowserRouter>
          <VendorAutoRedirect />
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/prices" element={<PricesPage />} />
              <Route path="/stalls" element={<StallsPage />} />
              <Route path="/markets" element={<MarketsPage />} />
              <Route path="/market/:id" element={<MarketDetailPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/profile" element={<ProfileNotificationsPage />} />
              <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
              <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
              <Route path="/stall/:id" element={<StallDetailPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/vendor" element={<VendorDashboardPage initialMode="dashboard" />} />
              <Route path="/vendor/login" element={<VendorDashboardPage initialMode="dashboard" />} />
              <Route path="/vendor/dashboard" element={<VendorDashboardPage initialMode="dashboard" />} />
              <Route path="/vendor/add-product" element={<VendorDashboardPage initialMode="add-product" />} />
              <Route path="/vendor/edit-product" element={<VendorDashboardPage initialMode="edit-product" />} />
              <Route path="/vendor/edit-product/:itemId" element={<VendorDashboardPage initialMode="edit-product" />} />
              <Route path="/stanon-owner-0911" element={<AdminDashboardPage />} />
              <Route path="/admin/invite/:token" element={<AdminInviteAcceptPage />} />
              <Route path="/invite-admin/:token" element={<AdminInviteAcceptPage />} />
              <Route path="/admin" element={<Navigate to="/" replace />} />
              <Route path="/admin/login" element={<Navigate to="/" replace />} />
              <Route path="/admin/dashboard" element={<Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </MarketProvider>
    </ErrorBoundary>
  );
}
