import Link from "next/link";
import { ArrowRight, Compass, Store } from "lucide-react";

import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function RegisterChoicePage() {
  return (
    <AuthCardLayout
      maxWidth="lg"
      badge={<Badge variant="forest">Choose Account Type</Badge>}
      title="Join OoruNodi"
      titleKn="ಊರು ನೋಡಿ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಖಾತೆ ತೆರೆಯಿರಿ"
      subtitle="Select the account type that matches how you use OoruNodi across Karnataka."
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col justify-between rounded-2xl border border-border bg-cream/60 p-5">
          <div className="space-y-2.5">
            <div className="flex size-11 items-center justify-center rounded-xl bg-forest/10 text-forest">
              <Compass className="size-5" />
            </div>
            <h2 className="text-lg font-bold text-ink">Tourist Account</h2>
            <p className="text-xs leading-relaxed text-secondary-ink">
              Explore Karnataka heritage, save destinations, manage preferences, and prepare for
              verified local bookings.
            </p>
          </div>
          <Button variant="primary" size="md" className="mt-5 w-full" asChild>
            <Link href="/register/tourist">
              Register as Tourist
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-border bg-cream/60 p-5">
          <div className="space-y-2.5">
            <div className="flex size-11 items-center justify-center rounded-xl bg-sunset/15 text-sunset">
              <Store className="size-5" />
            </div>
            <h2 className="text-lg font-bold text-ink">Business Owner Account</h2>
            <p className="text-xs leading-relaxed text-secondary-ink">
              For Karnataka homestays, tourist guides, artisans, food hosts, and adventure or
              rural tourism partners.
            </p>
          </div>
          <Button variant="secondary" size="md" className="mt-5 w-full" asChild>
            <Link href="/register/business">
              Register as Business Owner
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </div>

      <p className="mt-5 text-center text-xs text-secondary-ink">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-forest hover:underline">
          Sign in
        </Link>
      </p>
    </AuthCardLayout>
  );
}
