import React, { Suspense } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import AdminVerificationDetailPage from "@/app/admin/verifications/[id]/page";
import { ToastProvider } from "@/hooks/use-toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { AdminBusinessDetail } from "@/types/api";

const underReviewDetail: AdminBusinessDetail = {
  id: "biz-1",
  registration_ref: "ON-KA-2026-000001",
  slug: "malnad-homestay",
  owner_user_id: "owner-1",
  owner_name: "Kavya Shetty",
  owner_email: "kavya@example.com",
  owner_phone: "+919876543210",
  business_name: "Malnad Homestay",
  ownership_type: "sole_proprietorship",
  description: "Family-run homestay in Kodagu.",
  contact_email: "kavya@example.com",
  contact_phone: "+919876543210",
  verification_status: "pending",
  application_status: "under_review",
  publication_status: "draft",
  onboarding_completed: true,
  current_version: 1,
  registered_at: "2026-12-12T10:00:00Z",
  location: {
    address_line_1: "Estate Road 1",
    locality: "Madikeri",
    district_id: "dist-1",
    district_name: "Kodagu",
    postal_code: "571201",
  },
  categories: [
    {
      id: "map-1",
      category_id: "cat-1",
      category_slug: "accommodation",
      category_name: "Accommodation",
      is_primary: true,
      verification_status: "under_review",
      details: { property_type: "Homestay" },
    },
  ],
  images: [],
  documents: [
    {
      id: "doc-1",
      business_id: "biz-1",
      media_asset_id: "asset-1",
      document_type: "identity",
      document_label: "Identity Proof",
      resource_type: "raw",
      delivery_type: "authenticated",
      filename: "id.pdf",
      version_number: 1,
      verification_status: "pending",
      uploaded_at: "2026-12-12T10:00:00Z",
    },
  ],
  document_requirements: [],
  verification_history: [],
  versions: [],
  admin_notes: [],
};

const approvedDetail: AdminBusinessDetail = {
  ...underReviewDetail,
  verification_status: "approved",
  application_status: "approved",
  publication_status: "published",
  approved_at: "2026-12-12T10:05:00Z",
  categories: [
    {
      ...underReviewDetail.categories[0]!,
      verification_status: "approved",
    },
  ],
  documents: [
    {
      ...underReviewDetail.documents[0]!,
      verification_status: "approved",
      verified_at: "2026-12-12T10:04:00Z",
    },
  ],
};

const fetchDetailMock = vi.fn().mockResolvedValue({ data: underReviewDetail });
const transitionMock = vi.fn().mockResolvedValue({ data: approvedDetail });

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/verifications/biz-1",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    status: "authenticated",
    accessToken: "header.payload.signature",
    profile: {
      id: "admin-1",
      full_name: "Admin Reviewer",
      email: "admin@oorunodi.online",
      roles: ["admin"],
      account_status: "active",
      preferred_language: "en",
    },
    signOut: vi.fn(),
  }),
}));

vi.mock("@/services/auth.service", () => ({
  checkAdminAccess: vi.fn().mockResolvedValue({
    data: {
      user_id: "admin-1",
      email: "admin@oorunodi.online",
      full_name: "Admin Reviewer",
      roles: ["admin"],
      aal: "aal2",
      mfa_verified: true,
      access_granted: true,
    },
  }),
}));

vi.mock("@/services/admin.service", () => ({
  fetchAdminBusinessDetail: (...args: unknown[]) => fetchDetailMock(...args),
  transitionAdminBusiness: (...args: unknown[]) => transitionMock(...args),
  decideAdminCategory: vi.fn(),
  decideAdminDocument: vi.fn(),
}));

describe("AdminVerificationDetailPage approval state transition", () => {
  it("hides Approve and Reject controls and displays Verified & Approved after business approval", async () => {
    const paramsPromise = Promise.resolve({ id: "biz-1" });
    await act(async () => {
      render(
        <ToastProvider>
          <TooltipProvider>
            <Suspense fallback={<div>loading</div>}>
              <AdminVerificationDetailPage params={paramsPromise} />
            </Suspense>
          </TooltipProvider>
        </ToastProvider>
      );
    });

    const approveBusinessBtn = await screen.findByRole("button", {
      name: /Approve & Publish Business/i,
    });
    expect(approveBusinessBtn).toBeInTheDocument();

    fireEvent.click(approveBusinessBtn);

    await waitFor(() => {
      expect(transitionMock).toHaveBeenCalledWith("header.payload.signature", "biz-1", {
        action: "approve",
        reason: undefined,
        internal_note: undefined,
      });
    });

    await waitFor(() => {
      expect(screen.getByText(/Verified & Approved/i)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Approve & Publish Business/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Approve$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Reject/i })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Suspend Listing/i })).toBeInTheDocument();
    });
  });
});
