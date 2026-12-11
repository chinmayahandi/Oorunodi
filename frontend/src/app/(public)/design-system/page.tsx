import { notFound } from "next/navigation";

import { DesignSystemShowcase } from "@/components/design-system/DesignSystemShowcase";

export const dynamic = "force-dynamic";

export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <DesignSystemShowcase />;
}
