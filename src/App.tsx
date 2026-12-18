/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';
import OneSignal, { type IInitObject } from 'react-onesignal';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { MarketProvider, useMarket } from './context/MarketContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminInviteAcceptPage } from './pages/AdminInviteAcceptPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { DownloadPage } from './pages/DownloadPage';
import { HomePage } from './pages/HomePage';
import { MarketDetailPage } from './pages/MarketDetailPage';
import { MarketsPage } from './pages/MarketsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PartnersPage } from './pages/PartnersPage';
import { PricesPage } from './pages/PricesPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { ProfileNotificationsPage } from './pages/ProfileNotificationsPage';
import { StallDetailPage } from './pages/StallDetailPage';
import { StallsPage } from './pages/StallsPage';
import { VendorDashboardPage } from './pages/VendorDashboardPage';
import { VendorTransactionsPage } from './pages/VendorTransactionsPage';
import { LegalDocumentPage } from './pages/LegalDocumentPage';
import { AdvertisePage } from './pages/AdvertisePage';

function VendorAutoRedirect() {
  const { authReady, currentVendor, currentBuyer, activeAdminAccount } = useMarket();
  const location = useLocation();
  const navigate = useNavigate();
  const hasAutoDirectedRef = useRef(false);

  useEffect(() => {
    if (!authReady || hasAutoDirectedRef.current) return;
    hasAutoDirectedRef.current = true;

    if (
      !currentBuyer &&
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
  }, [authReady, currentVendor, currentBuyer, activeAdminAccount, location.pathname, navigate]);

  return null;
}

function OwnerAutoRedirect() {
  const { authReady, isAppOwner, isAdmin } = useMarket();
  const location = useLocation();
  const navigate = useNavigate();
  const hasAutoDirectedRef = useRef(false);

  useEffect(() => {
    if (!authReady || hasAutoDirectedRef.current) return;
    if ((isAppOwner || isAdmin) && (location.pathname === '/' || location.pathname === '/admin' || location.pathname === '/admin/login' || location.pathname === '/admin/dashboard')) {
      hasAutoDirectedRef.current = true;
      navigate('/ego-ole-owner-2026', { replace: true });
    }
  }, [authReady, isAppOwner, isAdmin, location.pathname, navigate]);

  return null;
}

const ONESIGNAL_APP_ID = '999470f4-2962-496c-b7d6-7bf3ccd5b6fc';
let oneSignalInitPromise: Promise<void> | null = null;

export default function App() {
  useEffect(() => {
    if (typeof window === 'undefined' || oneSignalInitPromise) return;

    const initOptions: IInitObject = {
      appId: ONESIGNAL_APP_ID,
      allowLocalhostAsSecureOrigin: true,
      serviceWorkerPath: 'OneSignalSDKWorker.js',
      serviceWorkerParam: { scope: '/push/onesignal/' },
      serviceWorkerOverrideForTypical: true,
      notifyButton: {
        enable: true,
      } as IInitObject['notifyButton'],
    };

    oneSignalInitPromise = OneSignal.init(initOptions)
      .then(() => {
        window.__egoOleOneSignalInitializedAppId = ONESIGNAL_APP_ID;
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err || '');
        if (/already initialized/i.test(msg)) {
          window.__egoOleOneSignalInitializedAppId = ONESIGNAL_APP_ID;
        }
        // Non-fatal in unsupported browsers or restricted preview contexts
      });
    window.__egoOleOneSignalInitPromise = oneSignalInitPromise;
  }, []);

  return (
    <ErrorBoundary>
      <MarketProvider>
        <BrowserRouter>
          <VendorAutoRedirect />
          <OwnerAutoRedirect />
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/prices" element={<PricesPage />} />
              <Route path="/stalls" element={<StallsPage />} />
              <Route path="/markets" element={<MarketsPage />} />
              <Route path="/market/:id" element={<MarketDetailPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/profile" element={<ProfileNotificationsPage />} />
              <Route path="/download" element={<DownloadPage />} />
              <Route path="/install" element={<Navigate to="/download" replace />} />
              <Route path="/partners" element={<PartnersPage />} />
              <Route path="/advertise" element={<AdvertisePage />} />
              <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
              <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
              <Route path="/terms" element={<LegalDocumentPage docType="terms" />} />
              <Route path="/refund-policy" element={<LegalDocumentPage docType="refund" />} />
              <Route path="/stall/:id" element={<StallDetailPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/vendor" element={<VendorDashboardPage initialMode="dashboard" />} />
              <Route path="/vendor/login" element={<VendorDashboardPage initialMode="dashboard" />} />
              <Route path="/vendor/dashboard" element={<VendorDashboardPage initialMode="dashboard" />} />
              <Route path="/vendor/transactions" element={<VendorTransactionsPage />} />
              <Route path="/vendor/add-product" element={<VendorDashboardPage initialMode="add-product" />} />
              <Route path="/vendor/edit-product" element={<VendorDashboardPage initialMode="edit-product" />} />
              <Route path="/vendor/edit-product/:itemId" element={<VendorDashboardPage initialMode="edit-product" />} />
              <Route path="/stanon-owner-0911" element={<AdminDashboardPage />} />
              <Route path="/ego-ole-owner-2026" element={<AdminDashboardPage />} />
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
