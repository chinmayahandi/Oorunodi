import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPlaceholderPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream py-12">
      <Container size="narrow" className="flex flex-col items-center">
        <OoruNodiBrand size="md" showKannada showTagline />
        <Card className="mt-8 w-full max-w-md">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="gold">Phase 2 Upcoming</Badge>
              <Lock className="size-4 text-forest" />
            </div>
            <CardTitle className="mt-2">Sign In to OoruNodi</CardTitle>
            <CardDescription>
              Supabase authentication is intentionally deferred to Phase 2. The login route shell
              is prepared here so navigation stays complete.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl border border-border bg-cream/70 p-4 text-xs leading-relaxed text-secondary-ink">
              In Phase 2, tourists, local tourism business owners, and administrators will sign in
              using verified Supabase Auth credentials.
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" asChild>
                <Link href="/">
                  <ArrowLeft className="size-3.5" />
                  Back to Home
                </Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link href="/register">Register Preview</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </Container>
    </div>
  );
}
