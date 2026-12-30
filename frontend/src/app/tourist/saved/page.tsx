"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Calendar, Download, Loader2, MapPin, Sparkles, Trash2 } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { resetSavedItemsClientCache } from "@/components/public/SaveToggleButton";
import {
  TouristGuardShell,
  type TouristSessionContextValue,
} from "@/components/tourist/TouristGuardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { formatPaiseToInr } from "@/lib/i18n";
import {
  fetchTouristSaved,
  removeTouristDestination,
  removeTouristService,
} from "@/services/dashboard.service";
import {
  deleteSavedItinerary,
  downloadSavedItineraryPdf,
  fetchSavedItineraries,
} from "@/services/phase8.service";
import type { SavedDestinationItem, SavedServiceItem } from "@/types/api";
import type { SavedItineraryOut } from "@/types/phase8";

function TouristSavedContent({ accessToken }: TouristSessionContextValue) {
  const { toast } = useToast();
  const [tab, setTab] = useState<"destinations" | "services" | "itineraries">("destinations");
  const [destinations, setDestinations] = useState<SavedDestinationItem[]>([]);
  const [services, setServices] = useState<SavedServiceItem[]>([]);
  const [itineraries, setItineraries] = useState<SavedItineraryOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSaved = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [res, itinRes] = await Promise.all([
        fetchTouristSaved(accessToken),
        fetchSavedItineraries(accessToken).catch(() => null),
      ]);
      setDestinations(res.data.destinations);
      setServices(res.data.services);
      if (itinRes) setItineraries(itinRes.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load saved items.");
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  const handleRemoveDestination = async (destinationId: string, name: string) => {
    setRemovingId(destinationId);
    try {
      await removeTouristDestination(accessToken, destinationId);
      setDestinations((prev) => prev.filter((d) => d.destination_id !== destinationId));
      resetSavedItemsClientCache();
      toast({
        title: "Destination removed",
        description: `${name} was removed from your saved places.`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove destination.");
    } finally {
      setRemovingId(null);
    }
  };

  const handleRemoveService = async (serviceId: string, title: string) => {
    setRemovingId(serviceId);
    try {
      await removeTouristService(accessToken, serviceId);
      setServices((prev) => prev.filter((s) => s.service_id !== serviceId));
      resetSavedItemsClientCache();
      toast({
        title: "Service removed",
        description: `${title} was removed from your saved services.`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove service.");
    } finally {
      setRemovingId(null);
    }
  };

  const handleRemoveItinerary = async (itineraryId: string, title: string) => {
    setRemovingId(itineraryId);
    try {
      await deleteSavedItinerary(itineraryId, accessToken);
      setItineraries((prev) => prev.filter((item) => item.id !== itineraryId));
      toast({ title: "Itinerary deleted", description: `${title} was removed.` });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not delete itinerary.");
    } finally {
      setRemovingId(null);
    }
  };

  const handleDownloadItineraryPdf = async (itineraryId: string) => {
    setDownloadingId(itineraryId);
    try {
      await downloadSavedItineraryPdf(itineraryId, accessToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not export PDF.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#172B24] sm:text-2xl">
            Saved
          </h1>
          <p className="text-xs text-[#64748B]">
            {destinations.length} destinations · {services.length} services · {itineraries.length}{" "}
            itineraries
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" asChild>
            <Link href="/trip-planner">Plan Trip</Link>
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <Link href="/explore">Explore</Link>
          </Button>
        </div>
      </div>

      {errorMsg && <ErrorState title="Saved List Error" message={errorMsg} />}

      <div className="grid grid-cols-3 gap-2 sm:flex sm:w-fit">
        <button
          type="button"
          onClick={() => setTab("destinations")}
          className={`min-h-[42px] cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
            tab === "destinations"
              ? "border-[#126B45] bg-[#126B45] text-white"
              : "border-[#E2E8F0] bg-white text-[#172B24] hover:bg-slate-50"
          }`}
        >
          Destinations ({destinations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("services")}
          className={`min-h-[42px] cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
            tab === "services"
              ? "border-[#126B45] bg-[#126B45] text-white"
              : "border-[#E2E8F0] bg-white text-[#172B24] hover:bg-slate-50"
          }`}
        >
          Services ({services.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("itineraries")}
          className={`min-h-[42px] cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
            tab === "itineraries"
              ? "border-[#126B45] bg-[#126B45] text-white"
              : "border-[#E2E8F0] bg-white text-[#172B24] hover:bg-slate-50"
          }`}
        >
          Trip Plans ({itineraries.length})
        </button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
          <Loader2 className="size-4 animate-spin text-[#126B45]" />
          Loading your saved places and services...
        </div>
      ) : tab === "destinations" ? (
        destinations.length === 0 ? (
          <EmptyState
            title="No saved destinations yet"
            description="Tap the heart icon on any Karnataka destination to save it for later."
            actionLabel="Explore Destinations"
            onAction={() => {
              window.location.href = "/tourist/explore";
            }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {destinations.map((dest) => (
              <DashboardPanel key={dest.saved_id} contentClassName="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="size-3.5 shrink-0 text-[#126B45]" />
                      <h3 className="truncate text-sm font-semibold text-slate-900">{dest.name}</h3>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {[dest.locality, dest.district_name].filter(Boolean).join(", ") || "Karnataka"}
                    </p>
                  </div>
                  <Badge variant={dest.is_available ? "forest" : "sunset"} className="shrink-0 text-[10px]">
                    {dest.is_available ? "Published" : "Unavailable"}
                  </Badge>
                </div>

                {!dest.is_available && dest.unavailable_reason && (
                  <p className="rounded-md bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                    {dest.unavailable_reason}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  {dest.is_available ? (
                    <Button variant="secondary" size="sm" className="h-7 px-2.5 text-xs" asChild>
                      <Link href={`/destinations/${dest.slug}`}>
                        View <ArrowUpRight className="size-3" />
                      </Link>
                    </Button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Listing offline</span>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-7 px-2.5 text-xs text-red-600 hover:text-red-700"
                    disabled={removingId === dest.destination_id}
                    onClick={() => handleRemoveDestination(dest.destination_id, dest.name)}
                  >
                    <Trash2 className="size-3" />
                    Remove
                  </Button>
                </div>
              </DashboardPanel>
            ))}
          </div>
        )
      ) : tab === "itineraries" ? (
        itineraries.length === 0 ? (
          <EmptyState
            title="No saved trip plans yet"
            description="Use the OoruNodi Trip Planner to build a Karnataka route and save it for offline reference."
            actionLabel="Open Trip Planner"
            onAction={() => {
              window.location.href = "/trip-planner";
            }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {itineraries.map((itin) => (
              <DashboardPanel key={itin.id} contentClassName="space-y-3 p-4">
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{itin.title}</h3>
                    <Badge variant="forest" className="shrink-0 text-[10px]">
                      {itin.days_count}d
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {itin.starting_city} → {itin.destination_name} · {itin.travelers_count}{" "}
                    travelers
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#126B45]">
                    <Calendar className="size-3.5" />
                    Est. ₹{itin.estimated_total_inr.toLocaleString("en-IN")}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="h-7 px-2.5 text-xs"
                      asChild
                    >
                      <Link href={`/trip-planner?itineraryId=${encodeURIComponent(itin.id)}`}>
                        Open <ArrowUpRight className="size-3" />
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 px-2.5 text-xs"
                      disabled={downloadingId === itin.id}
                      onClick={() => void handleDownloadItineraryPdf(itin.id)}
                    >
                      <Download className="size-3" />
                      PDF
                    </Button>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-7 px-2.5 text-xs text-red-600 hover:text-red-700"
                    disabled={removingId === itin.id}
                    onClick={() => void handleRemoveItinerary(itin.id, itin.title)}
                  >
                    <Trash2 className="size-3" />
                    Delete
                  </Button>
                </div>
              </DashboardPanel>
            ))}
          </div>
        )
      ) : services.length === 0 ? (
        <EmptyState
          title="No saved services yet"
          description="Browse Karnataka stays, guides, food, and cultural experiences to bookmark your favorites."
          actionLabel="Explore Services"
          onAction={() => {
            window.location.href = "/tourist/services";
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((svc) => (
            <DashboardPanel key={svc.saved_id} contentClassName="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="size-3.5 shrink-0 text-[#B45309]" />
                    <h3 className="truncate text-sm font-semibold text-slate-900">{svc.title}</h3>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {svc.business_name ?? svc.category_name ?? svc.category_slug}
                    {svc.district_name ? ` · ${svc.district_name}` : ""}
                  </p>
                </div>
                <Badge variant={svc.is_available ? "forest" : "sunset"} className="shrink-0 text-[10px]">
                  {svc.is_available ? "Available" : "Unavailable"}
                </Badge>
              </div>

              {svc.is_available && (svc.discounted_price_paise ?? svc.starting_price_paise) ? (
                <p className="text-xs font-bold text-[#126B45]">
                  {formatPaiseToInr(svc.discounted_price_paise ?? svc.starting_price_paise)}
                  {svc.pricing_unit ? ` / ${svc.pricing_unit.replace("_", " ")}` : ""}
                </p>
              ) : null}

              {!svc.is_available && svc.unavailable_reason && (
                <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                  {svc.unavailable_reason}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                {svc.is_available ? (
                  <Button variant="secondary" size="sm" className="h-7 px-2.5 text-xs" asChild>
                    <Link href={`/services/${svc.slug}`}>
                      Open <ArrowUpRight className="size-3" />
                    </Link>
                  </Button>
                ) : (
                  <span className="text-[11px] text-slate-400">Currently offline</span>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-7 px-2.5 text-xs text-red-600 hover:text-red-700"
                  disabled={removingId === svc.service_id}
                  onClick={() => handleRemoveService(svc.service_id, svc.title)}
                >
                  <Trash2 className="size-3" />
                  Remove
                </Button>
              </div>
            </DashboardPanel>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TouristSavedPage() {
  return (
    <TouristGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account", href: "/tourist" },
        { label: "Saved Places & Services" },
      ]}
    >
      {(ctx) => <TouristSavedContent {...ctx} />}
    </TouristGuardShell>
  );
}
