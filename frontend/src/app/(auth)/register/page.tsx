import Link from "next/link";
import { ArrowLeft, UserPlus } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function RegisterPlaceholderPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream py-12">
      <Container size="narrow" className="flex flex-col items-center">
        <OoruNodiBrand size="md" showKannada showTagline />
        <Card className="mt-8 w-full max-w-md">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="gold">Phase 2 Upcoming</Badge>
              <UserPlus className="size-4 text-forest" />
            </div>
            <CardTitle className="mt-2">Create OoruNodi Account</CardTitle>
            <CardDescription>
              Tourist onboarding and local business registration workflows will activate in Phase 2
              alongside Supabase Auth.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl border border-border bg-cream/70 p-4 text-xs leading-relaxed text-secondary-ink">
              Phase 1 delivers the design system, form primitives, and layout foundations only.
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" asChild>
                <Link href="/">
                  <ArrowLeft className="size-3.5" />
                  Back to Home
                </Link>
              </Button>
              <Button variant="secondary" size="sm" asChild>
                <Link href="/login">Login Preview</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </Container>
    </div>
  );
}
