"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Compass,
  Download,
  Edit3,
  ExternalLink,
  Info,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  Users,
} from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import {
  TouristGuardShell,
  type TouristSessionContextValue,
} from "@/components/tourist/TouristGuardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { formatPaiseToInr } from "@/lib/i18n";
import {
  deleteSavedItinerary,
  downloadSavedItineraryPdf,
  fetchSavedItineraries,
} from "@/services/phase8.service";
import type { SavedItineraryOut } from "@/types/phase8";

function TouristItinerariesContent({ accessToken }: TouristSessionContextValue) {
  const { toast } = useToast();
  const [itineraries, setItineraries] = useState<SavedItineraryOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchSavedItineraries(accessToken);
      setItineraries(res.data ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load your saved trip plans.");
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  async function handleDownload(id: string) {
    setDownloadingId(id);
    try {
      await downloadSavedItineraryPdf(id, accessToken);
    } catch (err) {
      toast({
        title: "Download failed",
        description: err instanceof Error ? err.message : "Could not export trip plan PDF.",
        variant: "error",
      });
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await deleteSavedItinerary(id, accessToken);
      setItineraries((prev) => prev.filter((item) => item.id !== id));
      toast({ title: "Trip plan deleted" });
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete trip plan.",
        variant: "error",
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="My Trip Plans"
        description="View, edit, reopen, download, or delete your saved Karnataka itineraries."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" asChild>
              <Link href="/tourist/bookings">Confirmed Bookings</Link>
            </Button>
            <Button size="sm" variant="primary" asChild>
              <Link href="/trip-planner">
                <Plus className="size-3.5" />
                Create New Trip Plan
              </Link>
            </Button>
          </div>
        }
      />

      <div className="flex items-start gap-2.5 rounded-2xl border border-[#F5B700]/40 bg-[#FAF7F0] p-4 text-xs text-[#172B24]">
        <Info className="mt-0.5 size-4 shrink-0 text-[#064E3B]" />
        <div>
          <p className="font-semibold text-[#064E3B]">Saved Trip Plans vs. Confirmed Bookings</p>
          <p className="mt-0.5 text-[#64748B]">
            Saved itineraries are personal planning drafts and do not hold rooms, reserve slots, or
            initiate payments. To reserve a stay, guide, or cab, open the recommended service and
            complete checkout via Book Now.
          </p>
        </div>
      </div>

      {errorMsg && <ErrorState title="Could Not Load Trip Plans" message={errorMsg} />}

      {loading ? (
        <DashboardPanel contentClassName="flex items-center justify-center py-12">
          <Loader2 className="size-5 animate-spin text-[#126B45]" />
          <span className="ml-2 text-xs text-[#64748B]">Loading saved trip plans...</span>
        </DashboardPanel>
      ) : itineraries.length === 0 ? (
        <EmptyState
          title="No saved trip plans yet"
          description="Use the OoruNodi Trip Planner to build a custom Karnataka route with verified stops and save it here."
          action={
            <Button size="sm" variant="primary" asChild>
              <Link href="/trip-planner">
                <Compass className="size-3.5" />
                Open Trip Planner
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {itineraries.map((plan) => {
            const days = Array.isArray(plan.itinerary_json?.days) ? plan.itinerary_json.days : [];
            const services = Array.isArray(plan.itinerary_json?.recommended_services)
              ? plan.itinerary_json.recommended_services
              : [];

            return (
              <DashboardPanel
                key={plan.id}
                contentClassName="flex h-full flex-col justify-between gap-4 p-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Badge variant="neutral">Planning Draft · Not Booked</Badge>
                      <h2 className="mt-1.5 font-display text-lg font-bold text-[#172B24]">
                        {plan.title}
                      </h2>
                    </div>
                    <span className="text-xs font-bold text-[#126B45]">
                      Est. INR {plan.estimated_total_inr.toLocaleString("en-IN")}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs text-[#64748B]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5 text-[#126B45]" />
                      {plan.starting_city} &rarr; {plan.destination_name}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="size-3.5 text-[#126B45]" />
                      {plan.days_count} day(s)
                      {plan.start_date ? ` · ${plan.start_date}` : ""}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5 text-[#126B45]" />
                      {plan.travelers_count} traveler(s)
                    </span>
                  </div>

                  {days.length > 0 && (
                    <div className="space-y-1.5 rounded-xl bg-[#F8FAF9] p-3 text-xs">
                      <p className="font-semibold text-[#172B24]">Planned Days ({days.length})</p>
                      <ul className="space-y-1 text-[#64748B]">
                        {days.slice(0, 3).map((d) => (
                          <li key={d.day_number} className="line-clamp-1">
                            <strong className="text-[#172B24]">Day {d.day_number}:</strong>{" "}
                            {d.title}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {services.length > 0 && (
                    <div className="space-y-1.5 text-xs">
                      <p className="font-semibold text-[#172B24]">
                        Linked Verified Services ({services.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {services.slice(0, 4).map((svc) => (
                          <Link
                            key={svc.id}
                            href={svc.href}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#172B24] hover:border-[#126B45]"
                          >
                            {svc.title}
                            {svc.starting_price_paise !== null && (
                              <span className="text-[#126B45]">
                                ({formatPaiseToInr(svc.starting_price_paise)})
                              </span>
                            )}
                            <ExternalLink className="size-3 text-[#64748B]" />
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" asChild>
                      <Link href={`/trip-planner?itineraryId=${encodeURIComponent(plan.id)}`}>
                        <Edit3 className="size-3.5" />
                        Reopen &amp; Edit
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleDownload(plan.id)}
                      disabled={downloadingId === plan.id}
                    >
                      <Download className="size-3.5" />
                      {downloadingId === plan.id ? "PDF..." : "PDF"}
                    </Button>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleDelete(plan.id)}
                    disabled={deletingId === plan.id}
                  >
                    <Trash2 className="size-3.5 text-rose-600" />
                    Delete
                  </Button>
                </div>
              </DashboardPanel>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function TouristItinerariesPage() {
  return (
    <TouristGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account", href: "/tourist" },
        { label: "My Trip Plans" },
      ]}
    >
      {(ctx) => <TouristItinerariesContent {...ctx} />}
    </TouristGuardShell>
  );
}
