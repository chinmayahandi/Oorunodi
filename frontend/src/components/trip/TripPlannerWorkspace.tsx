"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  ExternalLink,
  Hotel,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { formatPaiseToInr } from "@/lib/i18n";
import {
  downloadSavedItineraryPdf,
  fetchSavedItineraryById,
  generateTripItinerary,
  saveGeneratedItinerary,
  updateSavedItinerary,
} from "@/services/phase8.service";
import { getPublicDestinations } from "@/services/public.service";
import type {
  GeneratedItineraryPayload,
  ItineraryDayPlan,
  ItineraryStopItem,
  PlannedServiceRecommendation,
} from "@/types/phase8";
import type { PublicDestinationSummary, PublicDistrictSummary } from "@/types/public";

const INTEREST_OPTIONS = [
  "Heritage & Temples",
  "Nature & Waterfalls",
  "Coffee & Hills",
  "Beaches & Coast",
  "Wildlife & Safari",
  "Culture & Craft",
  "Local Cuisine",
  "Adventure",
];

const CATEGORY_LABELS: Record<string, string> = {
  accommodation: "Accommodation & Stays",
  "tourist-guides": "Verified Tourist Guides",
  transportation: "Transportation & Cabs",
  "local-food": "Traditional Food",
  "cultural-activities": "Cultural Experiences",
  "adventure-tourism": "Adventure Activities",
  handicrafts: "Local Handicrafts",
  "rural-tourism": "Rural Experiences",
};

interface TripPlannerWorkspaceProps {
  districts: PublicDistrictSummary[];
}

export function TripPlannerWorkspace({ districts }: TripPlannerWorkspaceProps) {
  const searchParams = useSearchParams();
  const { session } = useAuth();
  const { toast } = useToast();

  const initialDistrict = searchParams.get("district") ?? "";
  const initialDestSlug = searchParams.get("destination") ?? "";
  const editingIdParam = searchParams.get("itineraryId") ?? "";

  const [editingId, setEditingId] = useState<string>(editingIdParam);
  const [startingCity, setStartingCity] = useState("Bengaluru");
  const [selectedDistricts, setSelectedDistricts] = useState<string[]>(
    initialDistrict ? [initialDistrict] : []
  );
  const [destinationSlug, setDestinationSlug] = useState<string>(initialDestSlug);
  const [destinationOptions, setDestinationOptions] = useState<PublicDestinationSummary[]>([]);
  const [startDate, setStartDate] = useState("");
  const [daysCount, setDaysCount] = useState("3");
  const [travelersCount, setTravelersCount] = useState("2");
  const [budgetInr, setBudgetInr] = useState("15000");
  const [interests, setInterests] = useState<string[]>(["Heritage & Temples", "Nature & Waterfalls"]);
  const [transportPreference, setTransportPreference] = useState("Road Trip / Cab");
  const [accommodationPreference, setAccommodationPreference] = useState("Homestay / Boutique");

  const [plan, setPlan] = useState<GeneratedItineraryPayload | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [activeServiceCat, setActiveServiceCat] = useState<string>("all");
  const [selectedPoolStopId, setSelectedPoolStopId] = useState<string>("");
  const [targetDayNum, setTargetDayNum] = useState<number>(1);

  const [generating, setGenerating] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(editingIdParam || null);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load destinations for the first selected district dynamically from database
  useEffect(() => {
    const primaryDist = selectedDistricts[0];
    if (!primaryDist) {
      setDestinationOptions([]);
      return;
    }
    let active = true;
    void getPublicDestinations({ district: primaryDist, page: 1, page_size: 40 }).then((res) => {
      if (!active) return;
      setDestinationOptions(res?.items ?? []);
    });
    return () => {
      active = false;
    };
  }, [selectedDistricts]);

  // Load existing saved trip plan when opening ?itineraryId=...
  useEffect(() => {
    if (!editingIdParam || !session?.access_token) return;
    let active = true;
    setLoadingExisting(true);
    void fetchSavedItineraryById(editingIdParam, session.access_token)
      .then((res) => {
        if (!active) return;
        const saved = res.data;
        setEditingId(saved.id);
        setSavedId(saved.id);
        setCustomTitle(saved.title);
        setStartingCity(saved.starting_city);
        setStartDate(saved.start_date ?? "");
        setDaysCount(String(saved.days_count));
        setTravelersCount(String(saved.travelers_count));
        setBudgetInr(String(saved.budget_inr || 0));
        setInterests(saved.interests ?? []);
        if (saved.destination_slug) setDestinationSlug(saved.destination_slug);
        if (saved.itinerary_json && Array.isArray(saved.itinerary_json.days)) {
          setPlan(saved.itinerary_json as GeneratedItineraryPayload);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : "Could not load saved trip plan.");
      })
      .finally(() => {
        if (active) setLoadingExisting(false);
      });
    return () => {
      active = false;
    };
  }, [editingIdParam, session?.access_token]);

  function toggleDistrict(slug: string) {
    setSelectedDistricts((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug].slice(0, 6)
    );
    setDestinationSlug("");
  }

  function toggleInterest(tag: string) {
    setInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 8)
    );
  }

  function resolveDestinationLabel(): string {
    const destObj = destinationOptions.find((d) => d.slug === destinationSlug);
    if (destObj) return destObj.name;
    if (selectedDistricts.length > 0) {
      return selectedDistricts
        .map((s) => districts.find((d) => d.slug === s)?.name || s)
        .join(" & ");
    }
    return "Karnataka Highlights";
  }

  async function handleGenerate(event?: React.FormEvent) {
    if (event) event.preventDefault();
    setGenerating(true);
    setErrorMsg(null);
    setSavedId(editingId || null);

    try {
      const res = await generateTripItinerary(
        {
          starting_city: startingCity.trim() || "Bengaluru",
          district_slugs: selectedDistricts,
          destination_slug: destinationSlug || null,
          destination_name: resolveDestinationLabel(),
          start_date: startDate || null,
          days_count: Math.max(1, Math.min(14, Number(daysCount) || 3)),
          travelers_count: Math.max(1, Math.min(25, Number(travelersCount) || 2)),
          budget_inr: Math.max(0, Number(budgetInr) || 0),
          interests,
          transport_preference: transportPreference,
          accommodation_preference: accommodationPreference,
        },
        session?.access_token
      );
      setPlan(res.data);
      setCustomTitle(res.data.title);
      if (res.data.available_attractions_pool.length > 0) {
        setSelectedPoolStopId(res.data.available_attractions_pool[0]?.stop_id ?? "");
      }
      toast({
        title: "Karnataka itinerary built from verified records",
        description: `${res.data.days_count} day schedule with ${res.data.recommended_services.length} matched local services.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not generate trip itinerary right now.";
      setErrorMsg(msg);
      toast({ title: "Trip Planner Notice", description: msg, variant: "error" });
    } finally {
      setGenerating(false);
    }
  }

  // Interactive Day Stop Editing Helpers
  function updateDays(updater: (days: ItineraryDayPlan[]) => ItineraryDayPlan[]) {
    if (!plan) return;
    setPlan({ ...plan, days: updater(plan.days) });
  }

  function moveStopWithinDay(dayIdx: number, stopIdx: number, dir: -1 | 1) {
    updateDays((days) =>
      days.map((d, idx) => {
        if (idx !== dayIdx) return d;
        const target = stopIdx + dir;
        if (target < 0 || target >= d.stops.length) return d;
        const nextStops = [...d.stops];
        const a = nextStops[stopIdx];
        const b = nextStops[target];
        if (!a || !b) return d;
        nextStops[stopIdx] = b;
        nextStops[target] = a;
        return {
          ...d,
          stops: nextStops,
          places: nextStops.map((s) => s.name),
        };
      })
    );
  }

  function removeStop(dayIdx: number, stopIdx: number) {
    updateDays((days) =>
      days.map((d, idx) => {
        if (idx !== dayIdx) return d;
        const nextStops = d.stops.filter((_, i) => i !== stopIdx);
        return {
          ...d,
          stops: nextStops,
          places: nextStops.map((s) => s.name),
        };
      })
    );
  }

  function moveStopToDay(fromDayIdx: number, stopIdx: number, toDayIdx: number) {
    if (fromDayIdx === toDayIdx) return;
    updateDays((days) => {
      const movingStop = days[fromDayIdx]?.stops[stopIdx];
      if (!movingStop) return days;
      return days.map((d, idx) => {
        if (idx === fromDayIdx) {
          const next = d.stops.filter((_, i) => i !== stopIdx);
          return { ...d, stops: next, places: next.map((s) => s.name) };
        }
        if (idx === toDayIdx) {
          const next = [...d.stops, movingStop];
          return { ...d, stops: next, places: next.map((s) => s.name) };
        }
        return d;
      });
    });
  }

  function addStopFromPool() {
    if (!plan || !selectedPoolStopId) return;
    const candidate = plan.available_attractions_pool.find(
      (p) => p.stop_id === selectedPoolStopId
    );
    if (!candidate) return;
    const dayIndex = Math.max(0, Math.min(plan.days.length - 1, targetDayNum - 1));
    updateDays((days) =>
      days.map((d, idx) => {
        if (idx !== dayIndex) return d;
        if (d.stops.some((s) => s.stop_id === candidate.stop_id)) {
          toast({ title: `${candidate.name} is already on Day ${d.day_number}` });
          return d;
        }
        const newStop: ItineraryStopItem = {
          ...candidate,
          time_window_label: "Custom Stop",
        };
        const nextStops = [...d.stops, newStop];
        return { ...d, stops: nextStops, places: nextStops.map((s) => s.name) };
      })
    );
  }

  async function handleSaveOrUpdate() {
    if (!plan) return;
    if (!session?.access_token) {
      toast({
        title: "Sign in to save your trip plan",
        description: "Sign in with your Tourist account to save, edit, or download PDF trip plans.",
        variant: "error",
      });
      return;
    }

    setSaving(true);
    try {
      const titleToSave = customTitle.trim() || plan.title;
      const serializedJson = { ...plan, title: titleToSave } as unknown as Record<string, unknown>;

      if (editingId) {
        const res = await updateSavedItinerary(
          editingId,
          {
            title: titleToSave,
            start_date: startDate || null,
            days_count: plan.days.length,
            travelers_count: Number(travelersCount) || plan.travelers_count,
            budget_inr: Number(budgetInr) || plan.budget_inr,
            itinerary_json: serializedJson,
            estimated_total_inr: plan.estimated_total_inr,
          },
          session.access_token
        );
        setSavedId(res.data.id);
        toast({ title: "Trip plan updated", description: "Saved under Account -> My Trip Plans." });
      } else {
        const res = await saveGeneratedItinerary(
          {
            title: titleToSave,
            starting_city: plan.starting_city,
            destination_slug: destinationSlug || selectedDistricts[0] || null,
            destination_name: plan.destination_name,
            start_date: startDate || null,
            days_count: plan.days.length,
            travelers_count: plan.travelers_count,
            budget_inr: plan.budget_inr,
            interests,
            transport_preference: transportPreference,
            accommodation_preference: accommodationPreference,
            itinerary_json: serializedJson,
            estimated_total_inr: plan.estimated_total_inr,
          },
          session.access_token
        );
        setEditingId(res.data.id);
        setSavedId(res.data.id);
        toast({
          title: "Saved to My Trip Plans",
          description: "Remember: saved plans do not book rooms or hold inventory.",
        });
      }
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save trip plan.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDownloadPdf() {
    if (!savedId || !session?.access_token) {
      toast({
        title: "Save plan first",
        description: "Save your itinerary first to export a formatted PDF.",
      });
      return;
    }
    setDownloading(true);
    try {
      await downloadSavedItineraryPdf(savedId, session.access_token);
    } catch (err) {
      toast({
        title: "PDF export failed",
        description: err instanceof Error ? err.message : "Could not export PDF.",
        variant: "error",
      });
    } finally {
      setDownloading(false);
    }
  }

  const allServices: PlannedServiceRecommendation[] = plan?.recommended_services ?? [];
  const categoryKeys = Object.keys(plan?.recommended_by_category ?? {});
  const visibleServices =
    activeServiceCat === "all"
      ? allServices
      : (plan?.recommended_by_category?.[activeServiceCat] ?? []);

  return (
    <div className="space-y-6">
      {/* Configuration Form */}
      <form
        onSubmit={(e) => void handleGenerate(e)}
        className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#172B24]">
              Configure Your Karnataka Route
            </h2>
            <p className="text-xs text-[#64748B]">
              Built from verified attractions, distances, opening hours, and live service availability.
            </p>
          </div>
          {loadingExisting && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#126B45]">
              <Loader2 className="size-3.5 animate-spin" />
              Loading saved trip plan...
            </span>
          )}
        </div>

        {/* Multi-district chips */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#172B24]">
            Select Districts ({selectedDistricts.length || "All Karnataka"})
          </p>
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-[#FAF7F0] p-2.5">
            {districts.map((dist) => {
              const active = selectedDistricts.includes(dist.slug);
              return (
                <button
                  key={dist.id}
                  type="button"
                  onClick={() => toggleDistrict(dist.slug)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#064E3B] text-white"
                      : "border border-[#E2E8F0] bg-white text-[#172B24] hover:border-[#126B45]"
                  }`}
                >
                  {dist.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-xs font-semibold text-[#172B24]">
            Starting City
            <Input
              value={startingCity}
              onChange={(e) => setStartingCity(e.target.value)}
              placeholder="Bengaluru"
              required
            />
          </label>

          <label className="space-y-1 text-xs font-semibold text-[#172B24]">
            Specific Destination (Optional)
            <select
              value={destinationSlug}
              onChange={(e) => setDestinationSlug(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#FAF7F0]/60 px-3 text-sm text-[#172B24]"
            >
              <option value="">All destinations in selected districts</option>
              {destinationOptions.map((dest) => (
                <option key={dest.id} value={dest.slug}>
                  {dest.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-[#172B24]">
            Travel Start Date
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </label>

          <label className="space-y-1 text-xs font-semibold text-[#172B24]">
            Number of Days (1–14)
            <Input
              type="number"
              min={1}
              max={14}
              value={daysCount}
              onChange={(e) => setDaysCount(e.target.value)}
              required
            />
          </label>

          <label className="space-y-1 text-xs font-semibold text-[#172B24]">
            Travelers
            <Input
              type="number"
              min={1}
              max={25}
              value={travelersCount}
              onChange={(e) => setTravelersCount(e.target.value)}
              required
            />
          </label>

          <label className="space-y-1 text-xs font-semibold text-[#172B24]">
            Optional Budget (INR)
            <Input
              type="number"
              min={0}
              step={500}
              value={budgetInr}
              onChange={(e) => setBudgetInr(e.target.value)}
              placeholder="15000"
            />
          </label>

          <label className="space-y-1 text-xs font-semibold text-[#172B24]">
            Transport Preference
            <select
              value={transportPreference}
              onChange={(e) => setTransportPreference(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#FAF7F0]/60 px-3 text-sm text-[#172B24]"
            >
              <option value="Road Trip / Cab">Road Trip / Local Cab</option>
              <option value="Public Bus / KSRTC">Public Bus / KSRTC &amp; Auto</option>
              <option value="Self Drive">Self Drive</option>
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-[#172B24]">
            Stay Preference
            <select
              value={accommodationPreference}
              onChange={(e) => setAccommodationPreference(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#FAF7F0]/60 px-3 text-sm text-[#172B24]"
            >
              <option value="Homestay / Boutique">Verified Homestay / Estate Stay</option>
              <option value="Heritage Hotel / Resort">Heritage Hotel / Resort</option>
              <option value="Budget Lodge">Budget Lodge</option>
            </select>
          </label>
        </div>

        {/* Interests */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#172B24]">Travel Interests</p>
          <div className="flex flex-wrap gap-1.5">
            {INTEREST_OPTIONS.map((tag) => {
              const active = interests.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleInterest(tag)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#126B45] text-white"
                      : "border border-[#E2E8F0] bg-[#FAF7F0] text-[#172B24] hover:border-[#126B45]"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Button type="submit" variant="primary" disabled={generating}>
            {generating ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Building Itinerary...
              </>
            ) : (
              <>
                <Compass className="size-4" />
                Generate Karnataka Itinerary
              </>
            )}
          </Button>

          {session?.access_token && (
            <Button variant="secondary" size="sm" asChild>
              <Link href="/tourist/itineraries">View Saved Trip Plans</Link>
            </Button>
          )}
        </div>
      </form>

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>{errorMsg}</p>
        </div>
      )}

      {/* Generated & Editable Plan View */}
      {plan && (
        <div className="space-y-6">
          {/* Planning Notice */}
          <div className="rounded-2xl border border-[#F5B700]/40 bg-[#FAF7F0] p-4 text-xs text-[#172B24]">
            <p className="font-semibold text-[#064E3B]">Planning &amp; Availability Notice</p>
            <p className="mt-1 text-[#64748B]">{plan.disclaimer}</p>
          </div>

          {/* Summary & Save Actions */}
          <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex-1 space-y-2">
                <label className="block text-xs font-semibold text-[#64748B]">
                  Trip Plan Title (Editable)
                  <Input
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    className="mt-1 font-display text-base font-bold text-[#172B24]"
                  />
                </label>
                <div className="flex flex-wrap gap-2 text-xs text-[#64748B]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5 text-[#126B45]" />
                    From {plan.starting_city} to {plan.destination_name}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="size-3.5 text-[#126B45]" />
                    {plan.days.length} days{plan.start_date ? ` (${plan.start_date})` : ""}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5 text-[#126B45]" />
                    {plan.travelers_count} travelers
                  </span>
                  <span className="font-semibold text-[#172B24]">
                    Est. INR {plan.estimated_total_inr.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleGenerate()}
                  disabled={generating}
                >
                  <RefreshCw className="size-3.5" />
                  Refresh Services
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => void handleSaveOrUpdate()}
                  disabled={saving}
                >
                  <Bookmark className="size-3.5" />
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Save to My Trip Plans"}
                </Button>
                {savedId && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleDownloadPdf()}
                    disabled={downloading}
                  >
                    <Download className="size-3.5" />
                    {downloading ? "Downloading..." : "Download PDF"}
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
              <div className="flex items-start gap-2 rounded-xl bg-[#F8FAF9] p-3">
                <Car className="mt-0.5 size-4 shrink-0 text-[#126B45]" />
                <div>
                  <p className="font-semibold text-[#172B24]">Transport Overview</p>
                  <p className="text-[#64748B]">{plan.transport_summary}</p>
                </div>
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-[#F8FAF9] p-3">
                <Hotel className="mt-0.5 size-4 shrink-0 text-[#126B45]" />
                <div>
                  <p className="font-semibold text-[#172B24]">Accommodation Overview</p>
                  <p className="text-[#64748B]">{plan.accommodation_summary}</p>
                </div>
              </div>
            </div>

            {plan.missing_data_notes.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">Missing / Unverified Timing Notes</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {plan.missing_data_notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Add Stop From Database Pool */}
          {plan.available_attractions_pool.length > 0 && (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:flex-row sm:items-end">
              <label className="flex-1 space-y-1 text-xs font-semibold text-[#172B24]">
                Add Verified Place or Attraction
                <select
                  value={selectedPoolStopId}
                  onChange={(e) => setSelectedPoolStopId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#FAF7F0]/60 px-3 text-xs text-[#172B24]"
                >
                  {plan.available_attractions_pool.map((item) => (
                    <option key={item.stop_id} value={item.stop_id}>
                      {item.name} ({item.district_name || "Karnataka"})
                    </option>
                  ))}
                </select>
              </label>
              <label className="w-full space-y-1 text-xs font-semibold text-[#172B24] sm:w-32">
                Add to Day
                <select
                  value={String(targetDayNum)}
                  onChange={(e) => setTargetDayNum(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#FAF7F0]/60 px-3 text-xs text-[#172B24]"
                >
                  {plan.days.map((d) => (
                    <option key={d.day_number} value={d.day_number}>
                      Day {d.day_number}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="button" variant="secondary" size="sm" onClick={addStopFromPool}>
                <Plus className="size-3.5" />
                Add Stop
              </Button>
            </div>
          )}

          {/* Day-by-Day Interactive Schedule */}
          <div className="space-y-4">
            {plan.days.map((day, dayIdx) => (
              <div
                key={day.day_number}
                className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="forest">Day {day.day_number}</Badge>
                      {day.date && (
                        <span className="text-xs font-medium text-[#64748B]">{day.date}</span>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-lg font-bold text-[#172B24]">
                      {day.title}
                    </h3>
                    <p className="text-xs text-[#64748B]">{day.summary}</p>
                  </div>
                  <div className="text-right text-xs">
                    <span className="text-[#64748B]">Day Estimate</span>
                    <p className="font-bold text-[#172B24]">
                      INR {day.estimated_day_cost_inr.toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>

                {day.stops.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-[#64748B]">
                    No stops on Day {day.day_number}. Use &ldquo;Add Stop&rdquo; above or move a stop from another day.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {day.stops.map((stop, stopIdx) => (
                      <div
                        key={`${stop.stop_id}-${stopIdx}`}
                        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#FAF7F0]/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <Badge variant="gold">{stop.time_window_label}</Badge>
                            <span className="inline-flex items-center gap-1 font-medium text-[#64748B]">
                              <Clock className="size-3" /> ~{stop.estimated_visit_minutes} min visit
                            </span>
                            {stop.distance_from_prev_km !== null && (
                              <span className="text-[#126B45]">
                                · {stop.distance_from_prev_km} km road (~{stop.estimated_travel_minutes} min)
                              </span>
                            )}
                          </div>
                          <Link
                            href={stop.href}
                            className="inline-flex items-center gap-1 font-display text-base font-bold text-[#172B24] hover:text-[#126B45]"
                          >
                            {stop.name}
                            <ExternalLink className="size-3.5" />
                          </Link>
                          <div className="flex flex-wrap gap-3 text-xs text-[#64748B]">
                            <span>
                              Hours:{" "}
                              <strong className={stop.hours_verified ? "text-[#172B24]" : "text-amber-700"}>
                                {stop.visiting_hours || "Not verified in catalog"}
                              </strong>
                            </span>
                            {stop.entry_fees && <span>Entry: {stop.entry_fees}</span>}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            aria-label={`Move ${stop.name} up`}
                            disabled={stopIdx === 0}
                            onClick={() => moveStopWithinDay(dayIdx, stopIdx, -1)}
                          >
                            <ArrowUp className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            aria-label={`Move ${stop.name} down`}
                            disabled={stopIdx === day.stops.length - 1}
                            onClick={() => moveStopWithinDay(dayIdx, stopIdx, 1)}
                          >
                            <ArrowDown className="size-3.5" />
                          </Button>
                          {plan.days.length > 1 && (
                            <select
                              aria-label={`Move ${stop.name} to day`}
                              value={String(dayIdx)}
                              onChange={(e) => moveStopToDay(dayIdx, stopIdx, Number(e.target.value))}
                              className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs"
                            >
                              {plan.days.map((targetD, targetIdx) => (
                                <option key={targetD.day_number} value={targetIdx}>
                                  Day {targetD.day_number}
                                </option>
                              ))}
                            </select>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            aria-label={`Remove ${stop.name}`}
                            onClick={() => removeStop(dayIdx, stopIdx)}
                          >
                            <Trash2 className="size-3.5 text-rose-600" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {day.notes && <p className="text-xs text-[#64748B]">{day.notes}</p>}
              </div>
            ))}
          </div>

          {/* Automatic Related Stays, Guides, Transport & Local Services */}
          <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-6">
            <div>
              <h3 className="font-display text-xl font-bold text-[#172B24]">
                Available Stays, Guides, Transport &amp; Local Experiences
              </h3>
              <p className="text-xs text-[#64748B]">
                Checked against your selected route, {travelersCount} traveler(s) capacity
                {startDate ? `, and ${startDate}` : ""}. Book directly using Cashfree verified checkout.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveServiceCat("all")}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  activeServiceCat === "all"
                    ? "bg-[#064E3B] text-white"
                    : "border border-[#E2E8F0] bg-[#FAF7F0] text-[#172B24]"
                }`}
              >
                All Matched ({allServices.length})
              </button>
              {categoryKeys.map((slug) => (
                <button
                  key={slug}
                  type="button"
                  onClick={() => setActiveServiceCat(slug)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    activeServiceCat === slug
                      ? "bg-[#064E3B] text-white"
                      : "border border-[#E2E8F0] bg-[#FAF7F0] text-[#172B24]"
                  }`}
                >
                  {CATEGORY_LABELS[slug] ?? slug} ({plan.recommended_by_category[slug]?.length ?? 0})
                </button>
              ))}
            </div>

            {visibleServices.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No verified services matched for this category and date range yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleServices.map((svc) => {
                  const sp = new URLSearchParams();
                  if (startDate) sp.set("date", startDate);
                  if (Number(travelersCount) > 0) sp.set("guests", String(Number(travelersCount)));
                  const targetHref = sp.toString() ? `${svc.href}?${sp.toString()}` : svc.href;
                  return (
                    <div
                      key={svc.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="forest">{svc.category_name ?? svc.category_slug}</Badge>
                          {svc.distance_km !== null && (
                            <Badge variant="gold">{svc.distance_km.toFixed(1)} km away</Badge>
                          )}
                        </div>
                        <h4 className="font-display text-base font-bold text-[#172B24]">
                          {svc.title}
                        </h4>
                        <p className="text-xs text-[#64748B]">
                          {svc.subtitle}
                          {svc.district_name ? ` · ${svc.district_name}` : ""}
                        </p>
                        <p className="text-[11px] font-medium text-[#126B45]">{svc.match_reason}</p>
                      </div>

                      <div className="space-y-2 border-t border-slate-100 pt-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#172B24]">
                            {svc.starting_price_paise !== null
                              ? `From ${formatPaiseToInr(svc.starting_price_paise)}`
                              : "See live options"}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#126B45]">
                            <CheckCircle2 className="size-3.5" />
                            {svc.remaining_capacity !== null
                              ? `${svc.remaining_capacity} left`
                              : "Available"}
                          </span>
                        </div>
                        <Button variant="primary" size="sm" className="w-full" asChild>
                          <Link href={targetHref}>View &amp; Book Now</Link>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
