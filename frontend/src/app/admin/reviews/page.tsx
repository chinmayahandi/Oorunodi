"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, MapPin, ShieldCheck, Star } from "lucide-react";

import {
  AdminGuardShell,
  type AdminSessionContextValue,
} from "@/components/admin/AdminGuardShell";
import { ErrorState } from "@/components/common/ErrorState";
import {
  DashboardPageHeader,
  DashboardPanel,
} from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { fetchAdminBusinesses } from "@/services/admin.service";
import { fetchAdminCatalogDestinations } from "@/services/dashboard.service";
import {
  fetchAdminReviewModerationHistory,
  fetchAdminReviews,
  moderateAdminReview,
  verifyBusinessCoordinates,
  verifyDestinationCoordinates,
} from "@/services/phase8.service";
import type { AdminBusinessApplicationListItem, AdminDestinationItem } from "@/types/api";
import type { ReviewModerationHistoryOut, ReviewOut } from "@/types/phase8";

function AdminReviewsAndMapsContent({ accessToken }: AdminSessionContextValue) {
  const { toast } = useToast();
  const [tab, setTab] = useState<"reviews" | "maps">("reviews");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [reviews, setReviews] = useState<ReviewOut[]>([]);
  const [history, setHistory] = useState<ReviewModerationHistoryOut[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});

  const [destinations, setDestinations] = useState<AdminDestinationItem[]>([]);
  const [businesses, setBusinesses] = useState<AdminBusinessApplicationListItem[]>([]);
  const [coordEdits, setCoordEdits] = useState<Record<string, { lat: string; lng: string }>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [revRes, histRes, destRes, bizRes] = await Promise.all([
        fetchAdminReviews(accessToken, {
          moderation_status: statusFilter || undefined,
          page: 1,
          page_size: 20,
        }),
        fetchAdminReviewModerationHistory(accessToken),
        fetchAdminCatalogDestinations(accessToken, { page: 1, page_size: 25 }),
        fetchAdminBusinesses(accessToken, { status: "approved", page: 1, page_size: 25 }),
      ]);
      setReviews(revRes.data.items);
      setHistory(histRes.data);
      setDestinations(destRes.data.items);
      setBusinesses(bizRes.data.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load admin review & map controls.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleModerate(reviewId: string, nextStatus: "published" | "hidden" | "removed") {
    const reason = (reasonDrafts[reviewId] ?? "").trim();
    if (reason.length < 3) {
      toast({
        title: "Reason required",
        description: "Provide at least 3 characters explaining this moderation decision.",
        variant: "error",
      });
      return;
    }
    try {
      await moderateAdminReview(reviewId, { moderation_status: nextStatus, reason }, accessToken);
      toast({ title: `Review marked ${nextStatus}` });
      setReasonDrafts((prev) => ({ ...prev, [reviewId]: "" }));
      await loadAll();
    } catch (err) {
      toast({
        title: "Moderation failed",
        description: err instanceof Error ? err.message : "Could not update review status.",
        variant: "error",
      });
    }
  }

  async function handleVerifyDestination(dest: AdminDestinationItem) {
    const edit = coordEdits[dest.id];
    const lat = edit?.lat ? Number(edit.lat) : dest.latitude;
    const lng = edit?.lng ? Number(edit.lng) : dest.longitude;
    try {
      await verifyDestinationCoordinates(
        dest.id,
        {
          latitude: lat ?? null,
          longitude: lng ?? null,
          location_verified: true,
        },
        accessToken
      );
      toast({ title: `Verified coordinates for ${dest.name}` });
      await loadAll();
    } catch (err) {
      toast({
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not verify coordinates.",
        variant: "error",
      });
    }
  }

  async function handleVerifyBusiness(biz: AdminBusinessApplicationListItem) {
    const edit = coordEdits[biz.id];
    const lat = edit?.lat ? Number(edit.lat) : null;
    const lng = edit?.lng ? Number(edit.lng) : null;
    try {
      await verifyBusinessCoordinates(
        biz.id,
        { latitude: lat, longitude: lng, location_verified: true },
        accessToken
      );
      toast({ title: `Verified primary address coordinates for ${biz.business_name}` });
    } catch (err) {
      toast({
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not verify business coordinates.",
        variant: "error",
      });
    }
  }

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Reviews & Verified Map Coordinates"
        description="MFA-protected moderation of customer reviews and verified destination & business coordinates."
      />

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={tab === "reviews" ? "primary" : "secondary"}
          onClick={() => setTab("reviews")}
        >
          <Star className="size-3.5" />
          Review Moderation ({reviews.length})
        </Button>
        <Button
          size="sm"
          variant={tab === "maps" ? "primary" : "secondary"}
          onClick={() => setTab("maps")}
        >
          <MapPin className="size-3.5" />
          Map Coordinates
        </Button>
      </div>

      {errorMsg && <ErrorState title="Admin Load Error" message={errorMsg} />}

      {loading ? (
        <p className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="size-4 animate-spin text-[#126B45]" />
          Loading MFA admin controls...
        </p>
      ) : tab === "reviews" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {[
              { val: "", label: "All" },
              { val: "published", label: "Published" },
              { val: "hidden", label: "Hidden" },
              { val: "removed", label: "Removed" },
            ].map((f) => (
              <Button
                key={f.val || "all"}
                size="sm"
                variant={statusFilter === f.val ? "primary" : "secondary"}
                onClick={() => setStatusFilter(f.val)}
              >
                {f.label}
              </Button>
            ))}
          </div>

          <DashboardPanel title="Platform Reviews" contentClassName="space-y-3 p-5">
            {reviews.length === 0 ? (
              <p className="text-xs text-slate-500">No reviews matching this moderation filter.</p>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="space-y-2 rounded-xl border border-slate-200 bg-[#F8FAF9] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#172B24]">
                        {rev.service_title || "Service"} · {rev.rating}/5 ★
                      </span>
                      <Badge variant="neutral">{rev.moderation_status}</Badge>
                      <span className="text-slate-500">{rev.booking_ref}</span>
                    </div>
                    <span className="text-slate-500">
                      {rev.reviewer_name} → {rev.business_name}
                    </span>
                  </div>
                  {rev.comment && <p className="text-slate-700">{rev.comment}</p>}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Input
                      placeholder="Moderation reason (required)..."
                      value={reasonDrafts[rev.id] ?? ""}
                      onChange={(e) =>
                        setReasonDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                      }
                      className="h-9 bg-white text-xs sm:max-w-xs"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleModerate(rev.id, "published")}
                      >
                        Publish / Restore
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleModerate(rev.id, "hidden")}
                      >
                        Hide
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="text-red-600"
                        onClick={() => void handleModerate(rev.id, "removed")}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </DashboardPanel>

          <DashboardPanel title="Moderation History" contentClassName="p-5">
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">No moderation actions recorded yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {history.slice(0, 15).map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                  >
                    <span>
                      <strong>{item.action}</strong> ({item.previous_status} → {item.new_status}):{" "}
                      {item.reason}
                    </span>
                    <span className="text-slate-400">
                      {new Date(item.created_at).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </DashboardPanel>
        </div>
      ) : (
        <div className="space-y-5">
          <DashboardPanel title="Destination Coordinates Verification" contentClassName="space-y-3 p-5 text-xs">
            {destinations.map((dest) => {
              const edit = coordEdits[dest.id] ?? {
                lat: dest.latitude != null ? String(dest.latitude) : "",
                lng: dest.longitude != null ? String(dest.longitude) : "",
              };
              return (
                <div
                  key={dest.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#172B24]">{dest.name}</p>
                    <p className="text-slate-500">{dest.district_name || "Karnataka"}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      placeholder="Latitude"
                      value={edit.lat}
                      onChange={(e) =>
                        setCoordEdits((prev) => ({
                          ...prev,
                          [dest.id]: { ...edit, lat: e.target.value },
                        }))
                      }
                      className="h-8 w-28 text-xs"
                    />
                    <Input
                      placeholder="Longitude"
                      value={edit.lng}
                      onChange={(e) =>
                        setCoordEdits((prev) => ({
                          ...prev,
                          [dest.id]: { ...edit, lng: e.target.value },
                        }))
                      }
                      className="h-8 w-28 text-xs"
                    />
                    <Button size="sm" variant="secondary" onClick={() => void handleVerifyDestination(dest)}>
                      <ShieldCheck className="size-3.5" />
                      Verify
                    </Button>
                  </div>
                </div>
              );
            })}
          </DashboardPanel>

          <DashboardPanel title="Approved Business Map Verification" contentClassName="space-y-3 p-5 text-xs">
            {businesses.map((biz) => {
              const edit = coordEdits[biz.id] ?? { lat: "", lng: "" };
              return (
                <div
                  key={biz.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#172B24]">{biz.business_name}</p>
                    <p className="text-slate-500">{biz.district_name || "Karnataka"}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      placeholder="Lat (optional)"
                      value={edit.lat}
                      onChange={(e) =>
                        setCoordEdits((prev) => ({
                          ...prev,
                          [biz.id]: { ...edit, lat: e.target.value },
                        }))
                      }
                      className="h-8 w-28 text-xs"
                    />
                    <Input
                      placeholder="Lng (optional)"
                      value={edit.lng}
                      onChange={(e) =>
                        setCoordEdits((prev) => ({
                          ...prev,
                          [biz.id]: { ...edit, lng: e.target.value },
                        }))
                      }
                      className="h-8 w-28 text-xs"
                    />
                    <Button size="sm" variant="secondary" onClick={() => void handleVerifyBusiness(biz)}>
                      <ShieldCheck className="size-3.5" />
                      Verify Address
                    </Button>
                  </div>
                </div>
              );
            })}
          </DashboardPanel>
        </div>
      )}
    </div>
  );
}

export default function AdminReviewsPage() {
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console", href: "/admin" },
        { label: "Reviews & Maps" },
      ]}
    >
      {(ctx) => <AdminReviewsAndMapsContent {...ctx} />}
    </AdminGuardShell>
  );
}
