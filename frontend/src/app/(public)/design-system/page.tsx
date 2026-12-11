import Link from "next/link";

import { Container } from "@/components/common/Container";
import { EmptyState } from "@/components/common/EmptyState";
import { DesignSystemShowcase } from "@/components/design-system/DesignSystemShowcase";
import { Button } from "@/components/ui/button";

export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") {
    return (
      <Container size="narrow" className="py-16">
        <EmptyState
          title="Development-only Component Showcase"
          description="The interactive UI design system showcase is available in local development mode only."
        />
        <div className="mt-6 flex justify-center">
          <Button variant="primary" asChild>
            <Link href="/">Return to OoruNodi Home</Link>
          </Button>
        </div>
      </Container>
    );
  }

  return <DesignSystemShowcase />;
}
