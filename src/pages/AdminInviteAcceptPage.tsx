import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { useMarket } from '../context/MarketContext';
import { isInviteExpired } from '../lib/adminInvites';
import { isValidAdminPassword } from '../lib/phoneAuth';
import type { AdminInvite } from '../types/market';

export function AdminInviteAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const {
    user,
    getAdminInviteByToken,
    acceptAdminInvite,
    signInWithGoogleAdmin,
    signOutUser,
    authReady,
  } = useMarket();

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<AdminInvite | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [wrongEmailNotice, setWrongEmailNotice] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [adminCode, setAdminCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activatedSuccess, setActivatedSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function verifyToken() {
      if (!token) {
        setErrorMessage('Invite token is missing.');
        setLoading(false);
        return;
      }
      setAuthRequired(false);
      setWrongEmailNotice(null);
      setErrorMessage(null);

      try {
        setLoading(true);
        const inv = await getAdminInviteByToken(token);
        if (cancelled) return;

        if (!inv) {
          setErrorMessage('Invite expired, ask Owner to resend');
          setLoading(false);
          return;
        }

        if (inv.status === 'revoked') {
          setErrorMessage('This admin invite has been revoked by the Owner.');
          setLoading(false);
          return;
        }

        if (inv.status === 'accepted') {
          setErrorMessage('This invite link has already been used. Please log in at the secret admin URL.');
          setLoading(false);
          return;
        }

        if (isInviteExpired(inv.expiresAtMs) || inv.status === 'expired') {
          setErrorMessage('Invite expired, ask Owner to resend');
          setLoading(false);
          return;
        }

        if (
          user?.email &&
          user.email.trim().toLowerCase() !== inv.email.trim().toLowerCase()
        ) {
          setWrongEmailNotice(
            `Signed in as ${user.email}, which does not match invited email ${inv.email}. Sign out or switch to the invited Google account, or proceed with password setup.`
          );
        }

        setInvite(inv);
        setDisplayName(inv.name || '');
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : '';
          if (msg === 'AUTH_REQUIRED') {
            setAuthRequired(true);
          } else {
            setErrorMessage('Invite expired, ask Owner to resend');
          }
          setLoading(false);
        }
      }
    }

    if (authReady) {
      void verifyToken();
    }
    return () => {
      cancelled = true;
    };
  }, [token, authReady, user, getAdminInviteByToken]);

  const handleGoogleSignInForInvite = async (switchAccount = false) => {
    setGoogleBusy(true);
    setWrongEmailNotice(null);
    setErrorMessage(null);
    try {
      if (switchAccount) {
        await signOutUser();
      }
      await signInWithGoogleAdmin();
    } catch (err) {
      setWrongEmailNotice(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!token) {
      setSubmitError('Invite token is missing.');
      return;
    }

    const cleanCode = adminCode.replace(/\D+/g, '').trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setSubmitError('Please enter the 6-digit Admin Code from the App Owner.');
      return;
    }

    if (!isValidAdminPassword(password)) {
      setSubmitError('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match. Please re-enter.');
      return;
    }

    setSubmitting(true);
    try {
      await acceptAdminInvite({
        token,
        code: cleanCode,
        password,
        displayName: displayName.trim() || invite?.name || 'Admin',
      });
      setActivatedSuccess(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to activate admin account. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F5] dark:bg-[#0A0A0A] flex flex-col">
      {/* Black #0A0A0A Header with Gold #D4AF37 Branding */}
      <header className="bg-[#0A0A0A] border-b-2 border-[#D4AF37] text-[#FFFFFF] py-4 px-6 sticky top-0 z-30 shadow-md">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="EGO OLE?"
              className="h-10 w-10 rounded-full border border-[#D4AF37] object-contain bg-[#FFFFFF]"
            />
            <div>
              <span className="text-xs uppercase tracking-wider font-extrabold text-[#D4AF37] block">
                EGO OLE? Marketplace
              </span>
              <span className="text-base font-extrabold text-[#FFFFFF]">
                Admin Invitation System
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-xs font-bold text-[#F5F5F5]/80 hover:text-[#D4AF37] cursor-pointer"
          >
            Go to Marketplace
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md">
          {loading ? (
            <Card className="p-8 text-center bg-[#FFFFFF] dark:bg-[#111111] border-2 border-[#D4AF37] shadow-xl space-y-4">
              <Loader2 className="h-8 w-8 text-[#D4AF37] animate-spin mx-auto" />
              <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Verifying your admin invitation...
              </p>
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/70">
                Checking one-time invite token and expiration.
              </p>
            </Card>
          ) : authRequired ? (
            <Card className="p-6 sm:p-8 bg-[#FFFFFF] dark:bg-[#111111] border-2 border-[#D4AF37] shadow-xl space-y-5 text-center">
              <div className="h-14 w-14 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center mx-auto border border-[#D4AF37]">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Verify Your Invited Email
                </h1>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80 leading-relaxed">
                  Optionally sign in with your invited email account to verify your identity, or activate via your invite link.
                </p>
              </div>
              {wrongEmailNotice && (
                <div
                  role="alert"
                  className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-xs font-bold text-[#DC2626]"
                >
                  {wrongEmailNotice}
                </div>
              )}
              <Button
                type="button"
                disabled={googleBusy}
                onClick={() => handleGoogleSignInForInvite(false)}
                className="w-full bg-[#D4AF37] text-[#0A0A0A] font-extrabold hover:bg-[#D4AF37]/90 h-11"
              >
                <Mail className="h-4 w-4 mr-2" />
                {googleBusy ? 'Signing in...' : 'Sign in with Google'}
              </Button>
            </Card>
          ) : wrongEmailNotice ? (
            <Card className="p-6 sm:p-8 bg-[#FFFFFF] dark:bg-[#111111] border-2 border-[#DC2626] shadow-xl space-y-5 text-center">
              <div className="h-14 w-14 rounded-full bg-[#DC2626]/10 text-[#DC2626] flex items-center justify-center mx-auto border-2 border-[#DC2626]">
                <AlertCircle className="h-7 w-7" />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl font-extrabold text-[#DC2626]">
                  Wrong Email Account
                </h1>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80 leading-relaxed">
                  {wrongEmailNotice}
                </p>
              </div>
              <Button
                type="button"
                disabled={googleBusy}
                onClick={() => handleGoogleSignInForInvite(true)}
                className="w-full bg-[#D4AF37] text-[#0A0A0A] font-extrabold hover:bg-[#D4AF37]/90 h-11"
              >
                <Mail className="h-4 w-4 mr-2" />
                {googleBusy ? 'Switching...' : 'Switch Google Account'}
              </Button>
            </Card>
          ) : errorMessage ? (
            /* Expired or Used Link Error State */
            <Card className="p-6 sm:p-8 bg-[#FFFFFF] dark:bg-[#111111] border-2 border-[#DC2626] shadow-xl space-y-5 text-center">
              <div className="h-16 w-16 rounded-full bg-[#DC2626]/10 text-[#DC2626] flex items-center justify-center mx-auto border-2 border-[#DC2626]">
                <Clock className="h-8 w-8" />
              </div>

              <div className="space-y-2">
                <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-[#DC2626]/10 text-[#DC2626]">
                  Invitation Notice
                </span>
                <h1 className="text-xl font-extrabold text-[#DC2626]">
                  {errorMessage}
                </h1>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80 leading-relaxed">
                  Admin invite links are single-use and valid for exactly 24 hours from creation.
                  If your link is expired or already used, please ask the App Owner (Stanley Onuegbu) to generate a fresh invite for you.
                </p>
              </div>

              <div className="pt-2 space-y-2">
                <Button
                  onClick={() => navigate('/stanon-owner-0911')}
                  className="w-full bg-[#D4AF37] text-[#0A0A0A] font-extrabold hover:bg-[#D4AF37]/90 h-11"
                >
                  <Lock className="h-4 w-4 mr-2" />
                  Go to Admin Login (Secret URL)
                </Button>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="w-full text-xs font-bold text-[#333333] dark:text-[#F5F5F5] hover:text-[#D4AF37] py-2 cursor-pointer"
                >
                  Return to Home
                </button>
              </div>
            </Card>
          ) : activatedSuccess ? (
            /* Activated Success Screen */
            <Card className="p-6 sm:p-8 bg-[#FFFFFF] dark:bg-[#111111] border-2 border-[#D4AF37] shadow-xl space-y-5 text-center">
              <div className="h-16 w-16 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center mx-auto border-2 border-[#D4AF37]">
                <CheckCircle2 className="h-8 w-8" />
              </div>

              <div className="space-y-2">
                <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-[#D4AF37]/20 text-[#D4AF37]">
                  Account Activated
                </span>
                <h1 className="text-2xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Welcome to EGO OLE Admin!
                </h1>
                <p className="text-sm font-semibold text-[#D4AF37]">
                  {invite?.email}
                </p>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80 leading-relaxed">
                  Your administrator password has been securely saved. You have been granted full admin privileges to approve vendors, stalls, products, and prices.
                </p>
              </div>

              <div className="rounded-xl bg-[#0A0A0A] text-[#FFFFFF] p-4 text-left border border-[#D4AF37]/50 space-y-1">
                <p className="text-[11px] font-bold text-[#D4AF37] uppercase tracking-wider">
                  Important Secret URL
                </p>
                <p className="text-xs font-mono font-semibold break-all text-[#FFFFFF]">
                  /stanon-owner-0911
                </p>
                <p className="text-[11px] text-[#F5F5F5]/75">
                  Bookmark this secret URL. You can log in anytime with your Email and Password.
                </p>
              </div>

              <div className="pt-2">
                <Button
                  onClick={() => navigate('/stanon-owner-0911')}
                  className="w-full bg-[#D4AF37] text-[#0A0A0A] font-extrabold hover:bg-[#D4AF37]/90 h-11"
                >
                  <ShieldCheck className="h-4 w-4 mr-2" />
                  Open Admin Dashboard
                </Button>
              </div>
            </Card>
          ) : (
            /* Valid Invite Form: Set Password & Activate */
            <Card className="p-6 sm:p-8 bg-[#FFFFFF] dark:bg-[#111111] border-2 border-[#D4AF37] shadow-xl space-y-5">
              <div className="text-center space-y-2 pb-2 border-b border-[#F5F5F5] dark:border-[#333333]">
                <div className="h-12 w-12 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center mx-auto border border-[#D4AF37]">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <h1 className="text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Accept Admin Invitation
                </h1>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80">
                  You have been invited as an Administrator for EGO OLE Marketplace. Set your secure password below to activate your access.
                </p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-xs font-bold text-[#DC2626] flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Email (Read-only) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Admin Email (Locked)
                  </label>
                  <Input
                    type="email"
                    value={invite?.email || ''}
                    disabled
                    className="bg-[#F5F5F5] dark:bg-[#1C1C1C] font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-not-allowed opacity-90"
                  />
                </div>

                {/* 6-Digit Admin Code */}
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-[#D4AF37]" />
                      6-Digit Admin Code (from Owner)
                    </span>
                    <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                      Code expires in 24 hours
                    </span>
                  </label>
                  <Input
                    required
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={adminCode}
                    onChange={(e) => setAdminCode(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    className="font-mono text-lg tracking-[0.3em] font-extrabold text-center"
                  />
                </div>

                {/* Full Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Full Name / Display Name
                  </label>
                  <Input
                    required
                    type="text"
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Chinedu Eze"
                  />
                </div>

                {/* Password */}
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Create Admin Password (Min. 6 chars)
                  </label>
                  <div className="relative">
                    <Input
                      required
                      type={showPassword ? 'text' : 'password'}
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter a strong password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#0A0A0A] dark:text-[#F5F5F5] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Confirm Admin Password
                  </label>
                  <div className="relative">
                    <Input
                      required
                      type={showConfirmPassword ? 'text' : 'password'}
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#0A0A0A] dark:text-[#F5F5F5] cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="pt-2 space-y-3">
                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-[#D4AF37] text-[#0A0A0A] font-extrabold hover:bg-[#D4AF37]/90 h-11"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Setting Password...
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4 mr-2" />
                        Set Password &amp; Activate Admin
                      </>
                    )}
                  </Button>

                  <p className="text-[11px] text-center text-[#333333]/80 dark:text-[#F5F5F5]/70 leading-relaxed">
                    By activating, your account becomes an active administrator on EGO OLE. You will be able to log in at the secret admin URL anytime.
                  </p>
                </div>
              </form>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
