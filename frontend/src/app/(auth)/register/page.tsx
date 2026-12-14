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
      subtitle="Select the account type that matches how you use OoruNodi across Karnataka."
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAF9] p-5">
          <div className="space-y-2.5">
            <div className="flex size-11 items-center justify-center rounded-xl bg-[#126B45]/10 text-[#126B45]">
              <Compass className="size-5" />
            </div>
            <h2 className="text-lg font-bold text-[#172B24]">Tourist Account</h2>
            <p className="text-xs leading-relaxed text-[#64748B]">
              Explore Karnataka heritage and destinations, manage your travel profile, and stay
              updated with regional festivals and experiences.
            </p>
          </div>
          <Button variant="primary" size="md" className="mt-5 w-full" asChild>
            <Link href="/register/tourist">
              Register as Tourist
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAF9] p-5">
          <div className="space-y-2.5">
            <div className="flex size-11 items-center justify-center rounded-xl bg-[#F5B700]/15 text-[#946C00]">
              <Store className="size-5" />
            </div>
            <h2 className="text-lg font-bold text-[#172B24]">Business Owner Account</h2>
            <p className="text-xs leading-relaxed text-[#64748B]">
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
