"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Compass,
  Loader2,
  LogIn,
  LogOut,
  Shield,
  ShieldCheck,
  Store,
} from "lucide-react";

import { ErrorState } from "@/components/common/ErrorState";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { env } from "@/config/env";
import { BRANDING } from "@/constants/branding";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import {
  isValidEmail,
  resolveDashboardRoute,
  resolvePrimaryRole,
  sanitizeRedirectPath,
} from "@/lib/auth-validation";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary-url";
import { cn } from "@/lib/utils";
import {
  AuthServiceError,
  checkAdminAccess,
  fetchAuthMeWithRefresh,
  formatAuthError,
  getMfaAssuranceLevel,
  loginWithPassword,
  logoutAccount,
} from "@/services/auth.service";
import type { DashboardRole } from "@/types/navigation";

type PortalOption = {
  id: DashboardRole;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  eyebrow?: string;
  heading: string;
  subtitle: string;
  submitLabel: string;
};

const PORTAL_OPTIONS: readonly PortalOption[] = [
  {
    id: "tourist",
    label: "Tourist",
    shortLabel: "Tourist",
    icon: Compass,
    heading: "Welcome back.",
    subtitle: "Sign in to explore Karnataka destinations and manage your travel profile.",
    submitLabel: "Sign In",
  },
  {
    id: "business",
    label: "Business Owner",
    shortLabel: "Business",
    icon: Store,
    eyebrow: "OoruNodi Business",
    heading: "Welcome to OoruNodi Business.",
    subtitle:
      "Sign in to manage your businesses, application status, and verification documents.",
    submitLabel: "Sign in to Business Portal",
  },
  {
    id: "admin",
    label: "Administrator",
    shortLabel: "Admin",
    icon: Shield,
    heading: "Administrator Sign In",
    subtitle:
      "Authorized administrator portal. Multi-factor verification is enforced after sign-in.",
    submitLabel: "Secure Admin Sign In",
  },
];

const PORTAL_MAP: Record<DashboardRole, PortalOption> = {
  tourist: PORTAL_OPTIONS[0]!,
  business: PORTAL_OPTIONS[1]!,
  admin: PORTAL_OPTIONS[2]!,
};

const PORTAL_DISPLAY_NAMES: Record<DashboardRole, string> = {
  tourist: "Tourist Portal",
  business: "Business Portal",
  admin: "Administrator Portal",
};

interface RoleMismatchState {
  actualRole: DashboardRole;
  fullName: string;
  targetRoute: string;
}

function resolveInitialPortal(
  portalParam: string | null,
  roleParam: string | null,
  nextPath: string
): DashboardRole {
  const hint = (portalParam ?? roleParam ?? "").toLowerCase();
  if (hint === "business" || hint === "business_owner" || nextPath.startsWith("/business")) {
    return "business";
  }
  if (hint === "admin" || nextPath.startsWith("/admin")) {
    return "admin";
  }
  return "tourist";
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, profile, accessToken, refreshProfile, setVerifiedAuthState, signOut } = useAuth();
  const { toast } = useToast();

  const reason = searchParams.get("reason");
  const verifiedNotice = searchParams.get("verified") === "1";
  const emailChangedNotice = searchParams.get("email_changed") === "1";
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "");
  const portalParam = searchParams.get("portal");
  const roleParam = searchParams.get("role");

  const [selectedPortal, setSelectedPortal] = useState<DashboardRole>(() =>
    resolveInitialPortal(portalParam, roleParam, nextPath)
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [roleMismatch, setRoleMismatch] = useState<RoleMismatchState | null>(null);
  const mismatchLockRef = useRef(false);

  const activePortal = PORTAL_MAP[selectedPortal];

  const heroImageSrc =
    optimizeCloudinaryUrl(BRANDING.publicImages.heroWesternGhats, 1600) ??
    BRANDING.publicImages.heroWesternGhats;
  const cloudinaryLogoSrc =
    optimizeCloudinaryUrl(BRANDING.logo.cloudinaryMapUrl, 160) ??
    BRANDING.logo.cloudinaryMapUrl;

  // Redirect already-authenticated sessions unless a role-mismatch choice is active
  useEffect(() => {
    if (
      status !== "authenticated" ||
      !profile ||
      submitting ||
      roleMismatch ||
      mismatchLockRef.current
    ) {
      return;
    }

    const primaryRole = resolvePrimaryRole(profile.roles);
    if (!primaryRole) {
      router.replace("/unauthorized?reason=missing_role");
      return;
    }

    if (primaryRole === "admin") {
      getMfaAssuranceLevel()
        .then(async (aal) => {
          if (aal.currentLevel === "aal2" && accessToken) {
            await checkAdminAccess(accessToken).catch(() => undefined);
            router.replace("/admin");
          } else {
            router.replace("/admin/login?mfa=required");
          }
        })
        .catch(() => {
          router.replace("/admin/login?mfa=required");
        });
      return;
    }

    const defaultDestination = resolveDashboardRoute(profile.roles);
    const target =
      nextPath && !nextPath.startsWith("/admin") ? nextPath : defaultDestination;
    if (target && target !== "/login") {
      router.replace(target);
    }
  }, [status, profile, accessToken, submitting, roleMismatch, nextPath, router]);

  const handlePortalSwitch = (roleId: DashboardRole) => {
    setSelectedPortal(roleId);
    setErrorMessage(null);
    setNeedsVerification(false);
  };

  const handleContinueMismatch = () => {
    if (!roleMismatch) return;
    router.push(roleMismatch.targetRoute);
    router.refresh();
  };

  const handleSwitchAccount = async () => {
    mismatchLockRef.current = false;
    setRoleMismatch(null);
    setPassword("");
    setErrorMessage(null);
    await signOut();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setErrorMessage(null);
    setNeedsVerification(false);

    if (!isValidEmail(email)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    setSubmitting(true);
    let signedInSupabase = false;
    try {
      const authData = await loginWithPassword(email, password);
      const token = authData.session?.access_token;
      if (!token) {
        throw new AuthServiceError("No active session returned. Please try again.");
      }
      signedInSupabase = true;

      const { response: profileRes, accessToken: freshToken } =
        await fetchAuthMeWithRefresh(token);
      const roles = profileRes.data.roles;
      const primaryRole = resolvePrimaryRole(roles);

      if (!primaryRole) {
        await logoutAccount();
        router.replace("/unauthorized?reason=missing_role");
        return;
      }

      const targetDestination =
        primaryRole === "admin"
          ? "/admin/login?mfa=pending"
          : nextPath && !nextPath.startsWith("/admin")
            ? nextPath
            : resolveDashboardRoute(roles);

      // Compare selected portal against trusted DB role — never escalate or auto-enter wrong portal
      if (primaryRole !== selectedPortal) {
        mismatchLockRef.current = true;
        if (authData.session) {
          setVerifiedAuthState(authData.session, profileRes.data);
        } else {
          await refreshProfile();
        }
        setRoleMismatch({
          actualRole: primaryRole,
          fullName: profileRes.data.full_name,
          targetRoute: targetDestination,
        });
        return;
      }

      if (primaryRole === "admin") {
        const aal = await getMfaAssuranceLevel();
        if (authData.session) {
          setVerifiedAuthState(authData.session, profileRes.data);
        } else {
          await refreshProfile();
        }
        if (aal.currentLevel === "aal2") {
          await checkAdminAccess(freshToken);
          toast({
            title: "Administrator signed in",
            description: `Welcome back, ${profileRes.data.full_name}.`,
            variant: "success",
          });
          router.push("/admin");
          router.refresh();
          return;
        }
        router.push("/admin/login?mfa=pending");
        router.refresh();
        return;
      }

      if (authData.session) {
        setVerifiedAuthState(authData.session, profileRes.data);
      } else {
        await refreshProfile();
      }
      toast({
        title: "Signed in",
        description: `Welcome back, ${profileRes.data.full_name}.`,
        variant: "success",
      });

      router.push(targetDestination);
      router.refresh();
    } catch (err) {
      if (signedInSupabase) {
        await logoutAccount().catch(() => undefined);
      }
      const formatted = formatAuthError(err);
      setNeedsVerification(formatted.needsVerification);
      setErrorMessage(formatted.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAF9] lg:flex-row">
      {/* Desktop Left Visual Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#064E3B] p-10 text-white lg:flex lg:w-[46%] xl:w-[48%] xl:p-12">
        <Image
          src={heroImageSrc}
          alt="Misty Western Ghats landscape in Karnataka"
          fill
          loading="eager"
          sizes="50vw"
          className="object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#064E3B]/92 via-[#064E3B]/75 to-[#126B45]/68"
        />

        <div className="relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-3 rounded-xl whitespace-nowrap transition-opacity hover:opacity-90"
            aria-label="OoruNodi — Home"
          >
            <span className="inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-xs">
              <Image
                src={cloudinaryLogoSrc}
                alt={BRANDING.logo.alt}
                width={34}
                height={40}
                className="object-contain"
                loading="eager"
              />
            </span>
            <span className="text-xl font-bold tracking-tight text-white">OoruNodi</span>
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <h2 className="text-3xl leading-tight font-bold tracking-tight text-white xl:text-4xl">
            Discover more. Experience local.
          </h2>
          <p className="text-sm leading-relaxed text-white/85 xl:text-base">
            Explore verified Karnataka heritage sites, misty hill stations, coastal escapes, and
            authentic local tourism partners across the state.
          </p>
          <p className="inline-flex items-center gap-2 border-t border-white/20 pt-4 text-xs font-semibold tracking-wider text-[#F5B700] uppercase">
            Discover Karnataka. Support Local.
          </p>
        </div>
      </aside>

      {/* Right Authentication Column (Full Width Mobile + Split Desktop) */}
      <main className="flex flex-1 flex-col justify-between px-4 py-5 pb-24 sm:px-8 sm:py-8 lg:px-12 lg:py-10 lg:pb-10">
        {/* Top Bar */}
        <div className="mx-auto flex w-full max-w-[440px] items-center justify-between gap-3 lg:max-w-none">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-xl whitespace-nowrap lg:hidden"
            aria-label="OoruNodi — Home"
          >
            <span className="inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E2E8F0] bg-white p-1">
              <Image
                src={cloudinaryLogoSrc}
                alt={BRANDING.logo.alt}
                width={26}
                height={30}
                className="object-contain"
                loading="eager"
              />
            </span>
            <span className="text-base font-bold tracking-tight text-[#172B24]">OoruNodi</span>
          </Link>

          <Link
            href="/"
            className="ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#172B24] transition-colors hover:bg-slate-50"
          >
            <ArrowLeft className="size-3.5 text-[#126B45]" />
            Back to Home
          </Link>
        </div>

        {/* Form Container */}
        <div className="mx-auto my-auto w-full max-w-[440px] py-6">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-8">
            {/* Compact Role Selector */}
            <div
              role="tablist"
              aria-label="Select portal role"
              className="grid grid-cols-3 gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] p-1"
            >
              {PORTAL_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = selectedPortal === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={option.label}
                    onClick={() => handlePortalSwitch(option.id)}
                    className={cn(
                      "flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-medium transition-all sm:flex-row sm:gap-1.5 sm:px-2 sm:text-xs",
                      active
                        ? "bg-white font-semibold text-[#126B45] shadow-xs ring-1 ring-[#E2E8F0]"
                        : "text-[#64748B] hover:text-[#172B24]"
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        active ? "text-[#126B45]" : "text-[#64748B]"
                      )}
                      aria-hidden="true"
                    />
                    <span className="sm:hidden">{option.shortLabel}</span>
                    <span className="hidden sm:inline">{option.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Role Heading */}
            <div className="mt-5 space-y-1">
              {activePortal.eyebrow && (
                <p className="text-xs font-semibold tracking-wide text-[#126B45] uppercase">
                  {activePortal.eyebrow}
                </p>
              )}
              <h1 className="text-2xl font-bold tracking-tight text-[#172B24]">
                {activePortal.heading}
              </h1>
              <p className="text-sm leading-relaxed text-[#64748B]">{activePortal.subtitle}</p>
            </div>

            {/* Environment Notice */}
            {!env.supabaseConfigured && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#F5B700]/50 bg-[#FFF9EF] p-3.5 text-xs text-[#172B24]"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#946C00]" />
                <div>
                  <p className="font-semibold">Sign-in temporarily unavailable</p>
                  <p className="mt-0.5 text-[#64748B]">
                    Account authentication is unavailable right now. Please try again shortly.
                  </p>
                </div>
              </div>
            )}

            {/* Status Banners */}
            <div className="mt-4 space-y-3">
              {verifiedNotice && (
                <div className="rounded-xl border border-[#126B45]/25 bg-[#126B45]/5 p-3 text-xs font-medium text-[#172B24]">
                  Your email address has been verified. Sign in below to continue.
                </div>
              )}

              {emailChangedNotice && (
                <div className="rounded-xl border border-[#126B45]/25 bg-[#126B45]/5 p-3 text-xs font-medium text-[#172B24]">
                  Email update confirmed. Sign in with your verified email address.
                </div>
              )}

              {reason === "auth_required" && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] p-3 text-xs text-[#172B24]">
                  Please sign in with an authorized account to continue.
                </div>
              )}

              {errorMessage && (
                <div className="space-y-2">
                  <ErrorState title="Sign-in failed" message={errorMessage} />
                  {needsVerification && (
                    <Button variant="secondary" size="sm" className="min-h-[44px] w-full" asChild>
                      <Link
                        href={`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                      >
                        Resend Verification Email
                      </Link>
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Mismatch Safe Guidance or Login Form */}
            {roleMismatch ? (
              <div className="mt-5 space-y-4 rounded-xl border border-[#F5B700]/60 bg-[#FFF9EF] p-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#172B24]">Account Role Notice</p>
                  <p className="text-xs leading-relaxed text-[#64748B]">
                    Signed in as{" "}
                    <span className="font-semibold text-[#172B24]">{roleMismatch.fullName}</span>.
                    Your account belongs to the{" "}
                    <span className="font-semibold text-[#172B24]">
                      {PORTAL_DISPLAY_NAMES[roleMismatch.actualRole]}
                    </span>
                    , not the {PORTAL_DISPLAY_NAMES[selectedPortal]}.
                  </p>
                </div>

                <div className="space-y-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    className="min-h-[44px] w-full"
                    onClick={handleContinueMismatch}
                  >
                    <span>
                      {roleMismatch.actualRole === "admin"
                        ? "Continue to Administrator MFA"
                        : `Continue to ${PORTAL_DISPLAY_NAMES[roleMismatch.actualRole]}`}
                    </span>
                    <ArrowRight className="size-4" />
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    className="min-h-[44px] w-full bg-white"
                    onClick={handleSwitchAccount}
                  >
                    <LogOut className="size-4" />
                    <span>Sign Out &amp; Switch Account</span>
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                <Input
                  label="Email Address"
                  name="email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="h-11 border-[#E2E8F0] focus-visible:ring-[#126B45]"
                />

                <div className="space-y-1.5">
                  <PasswordInput
                    label="Password"
                    name="password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="h-11 border-[#E2E8F0] pr-11 focus-visible:ring-[#126B45]"
                  />
                  <div className="flex justify-end">
                    <Link
                      href="/forgot-password"
                      className="inline-flex min-h-[36px] items-center text-xs font-semibold text-[#126B45] hover:text-[#064E3B] hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="min-h-[44px] w-full bg-[#126B45] hover:bg-[#064E3B]"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      {selectedPortal === "admin" ? (
                        <ShieldCheck className="size-4" />
                      ) : selectedPortal === "business" ? (
                        <Store className="size-4" />
                      ) : (
                        <LogIn className="size-4" />
                      )}
                      <span>{activePortal.submitLabel}</span>
                    </>
                  )}
                </Button>
              </form>
            )}

            {/* Role-Specific Registration / Portal Footer */}
            <div className="mt-5 border-t border-[#E2E8F0] pt-4 text-center text-xs text-[#64748B]">
              {selectedPortal === "tourist" && (
                <p>
                  New to OoruNodi?{" "}
                  <Link
                    href="/register/tourist"
                    className="font-semibold text-[#126B45] hover:text-[#064E3B] hover:underline"
                  >
                    Create a tourist account
                  </Link>
                </p>
              )}

              {selectedPortal === "business" && (
                <p>
                  New business partner?{" "}
                  <Link
                    href="/register/business"
                    className="font-semibold text-[#126B45] hover:text-[#064E3B] hover:underline"
                  >
                    Create a business owner account
                  </Link>
                </p>
              )}

              {selectedPortal === "admin" && (
                <div className="space-y-1.5">
                  <p>
                    Administrator registration is disabled publicly. Mandatory MFA verification
                    applies.
                  </p>
                  <p>
                    <Link
                      href="/admin/login"
                      className="inline-flex items-center gap-1 font-semibold text-[#126B45] hover:text-[#064E3B] hover:underline"
                    >
                      <ShieldCheck className="size-3.5" />
                      <span>Open dedicated Admin MFA portal</span>
                    </Link>
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Subtle Legal Footer */}
        <p className="mx-auto w-full max-w-[440px] text-center text-xs text-[#64748B]">
          OoruNodi · Discover Karnataka. Support Local.
        </p>
      </main>

      {/* Public Mobile Bottom Navigation (Account highlighted; hidden when virtual keyboard opens) */}
      <MobileBottomNav />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAF9]" />}>
      <LoginFormContent />
    </Suspense>
  );
}
