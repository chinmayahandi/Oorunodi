import { Badge } from "@/components/ui/badge";
import type { ApplicationStatusType } from "@/types/api";

const STATUS_CONFIG: Record<
  string,
  {
    label: string;
    variant: "neutral" | "gold" | "coastal" | "sunset" | "forest" | "cultural";
  }
> = {
  draft: { label: "Draft", variant: "neutral" },
  submitted: { label: "Submitted", variant: "gold" },
  pending: { label: "Pending Review", variant: "gold" },
  under_review: { label: "Under Review", variant: "coastal" },
  correction_required: { label: "Correction Required", variant: "sunset" },
  approved: { label: "Approved", variant: "forest" },
  rejected: { label: "Rejected", variant: "cultural" },
  suspended: { label: "Suspended", variant: "cultural" },
};

export function BusinessStatusBadge({ status }: { status: ApplicationStatusType | string }) {
  const cfg = STATUS_CONFIG[status] ?? {
    label: status.replace(/_/g, " "),
    variant: "neutral" as const,
  };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function formatOwnershipType(raw: string | null | undefined): string {
  const labels: Record<string, string> = {
    sole_proprietorship: "Sole Proprietorship",
    partnership: "Partnership Firm",
    llp: "Limited Liability Partnership (LLP)",
    private_limited: "Private Limited Company",
    cooperative: "Cooperative Society",
    trust_ngo: "Trust / Cultural Organization",
    individual_operator: "Individual Licensed Operator",
  };
  if (!raw) return "Not specified";
  return labels[raw] ?? raw.replace(/_/g, " ");
}
