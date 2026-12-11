"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, UserPlus } from "lucide-react";

import { PasswordStrengthMeter } from "@/components/auth/PasswordStrengthMeter";
import { ErrorState } from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLocale } from "@/hooks/use-locale";
import { useToast } from "@/hooks/use-toast";
import {
  evaluatePasswordStrength,
  isValidEmail,
  isValidPhone,
  normalizePhone,
} from "@/lib/auth-validation";
import {
  AuthServiceError,
  type PublicSignupRole,
  registerAccount,
} from "@/services/auth.service";

export interface RoleRegistrationFormProps {
  role: PublicSignupRole;
}

export function RoleRegistrationForm({ role }: RoleRegistrationFormProps) {
  const router = useRouter();
  const { locale } = useLocale();
  const { toast } = useToast();

  const isBusiness = role === "business_owner";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState<"en" | "kn">(locale);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (fullName.trim().length < 2) {
      errors.fullName = "Please enter your full name (at least 2 characters).";
    }
    if (!isValidEmail(email)) {
      errors.email = "Please enter a valid email address.";
    }
    if (!isValidPhone(phone, isBusiness)) {
      errors.phone = isBusiness
        ? "Enter a valid 10–15 digit mobile number for business owner accounts."
        : "Enter a valid 10–15 digit phone number or leave blank.";
    }

    const strength = evaluatePasswordStrength(password);
    if (!strength.isValid) {
      errors.password =
        "Password must be at least 8 characters and include uppercase, lowercase, and a number.";
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
    if (!acceptedTerms) {
      errors.acceptedTerms = "You must accept the terms and privacy notice to continue.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const data = await registerAccount({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: normalizePhone(phone),
        password,
        preferredLanguage,
        role,
      });

      toast({
        title: "Account created",
        description: "Please verify your email address before signing in.",
        variant: "success",
      });

      const emailParam = encodeURIComponent(email.trim().toLowerCase());
      const needsConfirm = !data.session;
      router.push(
        needsConfirm
          ? `/verify-email?email=${emailParam}&role=${role}`
          : isBusiness
            ? "/business"
            : "/tourist"
      );
    } catch (err) {
      if (err instanceof AuthServiceError) {
        const isDuplicate =
          err.message.toLowerCase().includes("already") ||
          err.code.toLowerCase().includes("exists");
        setSubmitError(
          isDuplicate
            ? "An account with this email address already exists. Please sign in or reset your password."
            : err.message
        );
      } else {
        setSubmitError("Registration could not be completed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {submitError && (
        <ErrorState title="Registration Error" message={submitError} />
      )}

      <Input
        label={isBusiness ? "Owner Full Name" : "Full Name"}
        placeholder="e.g., Ananya Rao"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        errorText={fieldErrors.fullName}
        required
        autoComplete="name"
      />

      <Input
        label="Email Address"
        type="email"
        placeholder="name@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        errorText={fieldErrors.email}
        required
        autoComplete="email"
      />

      <Input
        label={isBusiness ? "Mobile Number" : "Phone Number (Optional)"}
        type="tel"
        placeholder="+919876543210"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        errorText={fieldErrors.phone}
        helperText={
          isBusiness
            ? "Required for verified business contact in later onboarding."
            : "Optional — used for booking updates in Phase 3."
        }
        required={isBusiness}
        autoComplete="tel"
      />

      <div className="space-y-2">
        <PasswordInput
          label="Password"
          placeholder="Create a strong password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          errorText={fieldErrors.password}
          required
          autoComplete="new-password"
        />
        <PasswordStrengthMeter password={password} />
      </div>

      <PasswordInput
        label="Confirm Password"
        placeholder="Re-enter your password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        errorText={fieldErrors.confirmPassword}
        required
        autoComplete="new-password"
      />

      <div className="space-y-1.5">
        <Label htmlFor="preferred-language-select">Preferred Language</Label>
        <Select
          value={preferredLanguage}
          onValueChange={(val) => setPreferredLanguage(val === "kn" ? "kn" : "en")}
        >
          <SelectTrigger id="preferred-language-select" aria-label="Preferred language">
            <SelectValue placeholder="Choose language" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="en">English (EN)</SelectItem>
            <SelectItem value="kn">ಕನ್ನಡ (Kannada)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1">
        <div className="flex items-start gap-2.5 pt-1">
          <Checkbox
            id="terms-consent"
            checked={acceptedTerms}
            onCheckedChange={(checked) => setAcceptedTerms(checked === true)}
          />
          <Label htmlFor="terms-consent" className="cursor-pointer text-xs leading-relaxed font-normal text-secondary-ink">
            I agree to OoruNodi&apos;s Terms of Service and Privacy Policy for{" "}
            {isBusiness ? "business owner account registration" : "tourist account registration"}.
          </Label>
        </div>
        {fieldErrors.acceptedTerms && (
          <p className="text-xs font-medium text-cultural">{fieldErrors.acceptedTerms}</p>
        )}
      </div>

      {isBusiness && (
        <div className="rounded-xl border border-sunset/30 bg-sunset/8 p-3 text-xs leading-relaxed text-ink">
          <strong>Note:</strong> Business owner account signup does not verify or publish a
          business automatically. Category registration and verification documents launch in Phase 4.
        </div>
      )}

      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Creating account...
          </>
        ) : (
          <>
            <UserPlus className="size-4" />
            {isBusiness ? "Create Business Owner Account" : "Create Tourist Account"}
          </>
        )}
      </Button>

      <p className="text-center text-xs text-secondary-ink">
        Already registered?{" "}
        <Link href="/login" className="font-semibold text-forest hover:underline">
          Sign in to OoruNodi
        </Link>
      </p>
    </form>
  );
}
