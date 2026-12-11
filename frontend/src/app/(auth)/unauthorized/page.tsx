import Link from "next/link";
import { Home, ShieldAlert } from "lucide-react";

import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function UnauthorizedPage() {
  return (
    <AuthCardLayout
      badge={<Badge variant="cultural">403 — Access Restricted</Badge>}
      title="Unauthorized Access"
      titleKn="ಈ ವಿಭಾಗಕ್ಕೆ ಪ್ರವೇಶ ಅನುಮತಿ ಇಲ್ಲ"
      subtitle="Your account role or multi-factor assurance level does not permit access to this workspace."
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-xl border border-cultural/25 bg-cultural/8 p-4 text-xs leading-relaxed text-ink">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-cultural" />
          <p>
            If you believe you should have access, verify that you are signed into the correct
            role account (Tourist, Business Owner, or MFA-verified Administrator).
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="primary" size="sm" asChild>
            <Link href="/">
              <Home className="size-3.5" />
              Portal Home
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
