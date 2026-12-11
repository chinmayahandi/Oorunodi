import Link from "next/link";
import { Home, ShieldAlert } from "lucide-react";

import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default async function UnauthorizedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const reason = typeof sp.reason === "string" ? sp.reason : "";
  const isMissingRole = reason === "missing_role";

  return (
    <AuthCardLayout
      badge={<Badge variant="cultural">403 — Access Denied</Badge>}
      title={isMissingRole ? "Account Configuration Error" : "Unauthorized Access"}
      subtitle={
        isMissingRole
          ? "Your signed-in account does not have an active application role assigned."
          : "Your account role or multi-factor assurance level does not permit access to this workspace."
      }
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-xl border border-cultural/25 bg-cultural/8 p-4 text-xs leading-relaxed text-ink">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-cultural" />
          <p>
            {isMissingRole
              ? "Dashboard access is denied because no valid role is configured for this account. Please contact an OoruNodi administrator to complete your account setup."
              : "Verify that you are signed into the correct authorized account (Tourist, Business Owner, or MFA-verified Administrator)."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="primary" size="sm" asChild>
            <Link href="/">
              <Home className="size-3.5" />
              Home
            </Link>
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <Link href="/login">Switch Account</Link>
          </Button>
        </div>
      </div>
    </AuthCardLayout>
  );
}
