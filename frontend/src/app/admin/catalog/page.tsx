"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ImagePlus,
  Layers,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Star,
} from "lucide-react";

import {
  AdminGuardShell,
  type AdminSessionContextValue,
} from "@/components/admin/AdminGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { invalidateAdminPublicCache } from "@/services/admin.service";
import { fetchAllDistrictOptions } from "@/services/business.service";
import {
  createAdminAttraction,
  createAdminDestination,
  fetchAdminCatalogAttractions,
  fetchAdminCatalogCategories,
  fetchAdminCatalogDestinations,
  updateAdminAttraction,
  updateAdminCategory,
  updateAdminDestination,
} from "@/services/dashboard.service";
import { uploadMediaAsset } from "@/services/storage.service";
import type {
  AdminAttractionItem,
  AdminCategoryItem,
  AdminDestinationItem,
} from "@/types/api";
import type { PublicDistrictSummary } from "@/types/public";

function AdminCatalogContent({ accessToken }: AdminSessionContextValue) {
  const { toast } = useToast();
  const [tab, setTab] = useState<"destinations" | "attractions" | "categories">("destinations");
  const [districts, setDistricts] = useState<PublicDistrictSummary[]>([]);
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [destinations, setDestinations] = useState<AdminDestinationItem[]>([]);
  const [allDestinations, setAllDestinations] = useState<AdminDestinationItem[]>([]);
  const allDestinationsLoadedRef = React.useRef(false);
  const [attractions, setAttractions] = useState<AdminAttractionItem[]>([]);
  const [attrTotal, setAttrTotal] = useState(0);
  const [attrLoading, setAttrLoading] = useState(false);
  const [destTotal, setDestTotal] = useState(0);
  const [destPage, setDestPage] = useState(1);
  const [destTotalPages, setDestTotalPages] = useState(1);
  const [q, setQ] = useState("");
  const [districtFilter, setDistrictFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [flushing, setFlushing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create Attraction form state
  const [showCreateAttrForm, setShowCreateAttrForm] = useState(false);
  const [attrDestId, setAttrDestId] = useState("");
  const [attrName, setAttrName] = useState("");
  const [attrType, setAttrType] = useState("landmark");
  const [attrHours, setAttrHours] = useState("");
  const [attrFees, setAttrFees] = useState("");
  const [attrMinutes, setAttrMinutes] = useState("90");
  const [attrLat, setAttrLat] = useState("");
  const [attrLng, setAttrLng] = useState("");
  const [attrSummary, setAttrSummary] = useState("");
  const [attrDesc, setAttrDesc] = useState("");
  const [creatingAttr, setCreatingAttr] = useState(false);

  // Create Destination form toggle
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDistrictId, setNewDistrictId] = useState("");
  const [newLocality, setNewLocality] = useState("");
  const [newBestTime, setNewBestTime] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const loadStatic = useCallback(async () => {
    const [dList, catRes] = await Promise.all([
      fetchAllDistrictOptions(),
      fetchAdminCatalogCategories(accessToken),
    ]);
    setDistricts(dList);
    setCategories(catRes.data);
    setNewDistrictId((prev) => prev || dList[0]?.id || "");
  }, [accessToken]);

  const loadAttractions = useCallback(async () => {
    setAttrLoading(true);
    try {
      const needDestOptions = !allDestinationsLoadedRef.current;
      const [attrRes, destOptRes] = await Promise.all([
        fetchAdminCatalogAttractions(accessToken, {
          q: q.trim() || undefined,
          district_id: districtFilter,
          status: statusFilter,
          page: 1,
          page_size: 30,
        }),
        needDestOptions
          ? fetchAdminCatalogDestinations(accessToken, { page: 1, page_size: 50 })
          : Promise.resolve(null),
      ]);
      setAttractions(attrRes.data.items);
      setAttrTotal(attrRes.data.total);
      if (destOptRes) {
        allDestinationsLoadedRef.current = true;
        setAllDestinations(destOptRes.data.items);
        setAttrDestId((prev) => prev || destOptRes.data.items[0]?.id || "");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load tourist attractions.");
    } finally {
      setAttrLoading(false);
    }
  }, [accessToken, q, districtFilter, statusFilter]);

  const loadDestinations = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminCatalogDestinations(accessToken, {
        q: q.trim() || undefined,
        district_id: districtFilter,
        status: statusFilter,
        page: destPage,
        page_size: 15,
      });
      setDestinations(res.data.items);
      setDestTotal(res.data.total);
      setDestTotalPages(Math.max(1, res.data.total_pages));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load catalog records.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, q, districtFilter, statusFilter, destPage]);

  useEffect(() => {
    void loadStatic().catch((err) => {
      setErrorMsg(err instanceof Error ? err.message : "Could not load districts/categories.");
    });
  }, [loadStatic]);

  useEffect(() => {
    void loadDestinations();
  }, [loadDestinations]);

  useEffect(() => {
    if (tab === "attractions") {
      void loadAttractions();
    }
  }, [tab, loadAttractions]);

  const handleCreateAttraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attrDestId || attrName.trim().length < 2 || attrDesc.trim().length < 10) {
      setErrorMsg("Destination, attraction name (2+ chars), and description (10+ chars) are required.");
      return;
    }
    setCreatingAttr(true);
    setErrorMsg(null);
    try {
      await createAdminAttraction(accessToken, {
        destination_id: attrDestId,
        name: attrName.trim(),
        attraction_type: attrType,
        summary: attrSummary.trim() || null,
        description: attrDesc.trim(),
        visiting_hours: attrHours.trim() || null,
        entry_fees: attrFees.trim() || null,
        estimated_visit_minutes: Number(attrMinutes) || 90,
        latitude: attrLat ? Number(attrLat) : null,
        longitude: attrLng ? Number(attrLng) : null,
        publication_status: "published",
      });
      setAttrName("");
      setAttrSummary("");
      setAttrDesc("");
      setAttrHours("");
      setAttrFees("");
      setAttrLat("");
      setAttrLng("");
      setShowCreateAttrForm(false);
      triggerPublicRevalidate(["/explore", "/destinations"]);
      toast({
        title: "Tourist attraction created",
        description: "Automatically synced to destination, district, map, and Trip Planner.",
        variant: "success",
      });
      await loadAttractions();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not create attraction.");
    } finally {
      setCreatingAttr(false);
    }
  };

  const handleToggleAttractionStatus = async (
    attr: AdminAttractionItem,
    nextStatus: "published" | "archived"
  ) => {
    setBusyId(attr.id);
    try {
      const res = await updateAdminAttraction(accessToken, attr.id, {
        publication_status: nextStatus,
      });
      setAttractions((prev) => prev.map((a) => (a.id === attr.id ? res.data : a)));
      triggerPublicRevalidate([`/attractions/${attr.slug}`, "/explore", "/destinations"]);
      toast({
        title: nextStatus === "published" ? "Attraction published" : "Attraction archived",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update attraction.");
    } finally {
      setBusyId(null);
    }
  };

  const triggerPublicRevalidate = useCallback(
    (paths: string[] = []) => {
      void fetch("/api/revalidate", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tags: [
            "public-home",
            "public-districts",
            "public-destinations",
            "public-categories",
            "public-search",
          ],
          paths,
        }),
      }).catch(() => undefined);
    },
    [accessToken]
  );

  const handleFlushCache = async () => {
    setFlushing(true);
    try {
      await invalidateAdminPublicCache(accessToken);
      triggerPublicRevalidate(["/explore", "/destinations", "/districts", "/map"]);
      toast({
        title: "Public caches invalidated",
        description: "District, destination, and category lookups refreshed.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Cache invalidation failed.");
    } finally {
      setFlushing(false);
    }
  };

  const handleToggleCategory = async (cat: AdminCategoryItem) => {
    setBusyId(cat.id);
    try {
      const res = await updateAdminCategory(accessToken, cat.id, {
        is_active: !cat.is_active,
      });
      setCategories((prev) => prev.map((c) => (c.id === cat.id ? res.data : c)));
      triggerPublicRevalidate(["/categories"]);
      toast({
        title: `${cat.name} ${res.data.is_active ? "activated" : "deactivated"}`,
        description: "Existing business and service relationships remain preserved.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update category.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDestinationStatus = async (
    dest: AdminDestinationItem,
    nextStatus: "published" | "archived"
  ) => {
    setBusyId(dest.id);
    try {
      const res = await updateAdminDestination(accessToken, dest.id, {
        publication_status: nextStatus,
      });
      setDestinations((prev) => prev.map((d) => (d.id === dest.id ? res.data : d)));
      triggerPublicRevalidate([`/destinations/${dest.slug}`]);
      toast({
        title: nextStatus === "published" ? "Destination published" : "Destination archived",
        description: `${dest.name} status updated safely without deleting records.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update destination.");
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleFeatured = async (dest: AdminDestinationItem) => {
    setBusyId(dest.id);
    try {
      const res = await updateAdminDestination(accessToken, dest.id, {
        is_featured: !dest.is_featured,
      });
      setDestinations((prev) => prev.map((d) => (d.id === dest.id ? res.data : d)));
      triggerPublicRevalidate([`/destinations/${dest.slug}`]);
      toast({
        title: res.data.is_featured ? "Marked as Featured" : "Removed from Featured",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not toggle featured flag.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDestinationImageUpload = async (
    dest: AdminDestinationItem,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusyId(dest.id);
    try {
      await uploadMediaAsset(accessToken, {
        scope: "destination_image",
        file,
        destinationId: dest.id,
        districtId: dest.district_id,
        altText: `${dest.name} Karnataka`,
      });
      triggerPublicRevalidate([`/destinations/${dest.slug}`, "/explore", "/destinations"]);
      toast({
        title: "Destination image uploaded",
        description: "Cloudinary asset stored and public destination page refreshed.",
        variant: "success",
      });
      await loadDestinations();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not upload destination image.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDistrictId || newName.trim().length < 2 || newDescription.trim().length < 10) {
      setErrorMsg("District, destination name (2+ chars), and description (10+ chars) are required.");
      return;
    }
    setCreating(true);
    setErrorMsg(null);
    try {
      const created = await createAdminDestination(accessToken, {
        district_id: newDistrictId,
        name: newName.trim(),
        locality: newLocality.trim() || null,
        best_time_to_visit: newBestTime.trim() || null,
        description: newDescription.trim(),
        publication_status: "published",
      });
      triggerPublicRevalidate([`/destinations/${created.data.slug}`, "/destinations", "/explore"]);
      setNewName("");
      setNewLocality("");
      setNewBestTime("");
      setNewDescription("");
      setShowCreateForm(false);
      toast({
        title: "Destination added",
        description: "Published to the Karnataka destinations catalog.",
        variant: "success",
      });
      await loadDestinations();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not create destination.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Destinations, Attractions & Categories"
        description="Manage Karnataka destinations, tourist attractions, tourism categories, and public catalog caches."
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={flushing}
              onClick={handleFlushCache}
            >
              <RefreshCw className={`size-3.5 ${flushing ? "animate-spin" : ""}`} />
              Refresh Public Cache
            </Button>
            {tab === "destinations" && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setShowCreateForm((v) => !v)}
              >
                <Plus className="size-3.5" />
                {showCreateForm ? "Close Form" : "Add Destination"}
              </Button>
            )}
            {tab === "attractions" && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setShowCreateAttrForm((v) => !v)}
              >
                <Plus className="size-3.5" />
                {showCreateAttrForm ? "Close Form" : "Add Attraction"}
              </Button>
            )}
          </>
        }
      />

      {errorMsg && <ErrorState title="Catalog Error" message={errorMsg} />}

      {/* Tab switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("destinations")}
          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
            tab === "destinations"
              ? "border-[#126B45] bg-[#126B45] text-white"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Karnataka Destinations ({destTotal})
        </button>
        <button
          type="button"
          onClick={() => setTab("attractions")}
          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
            tab === "attractions"
              ? "border-[#126B45] bg-[#126B45] text-white"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Tourist Attractions{attrTotal > 0 ? ` (${attrTotal})` : ""}
        </button>
        <button
          type="button"
          onClick={() => setTab("categories")}
          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
            tab === "categories"
              ? "border-[#126B45] bg-[#126B45] text-white"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Tourism Categories ({categories.length})
        </button>
      </div>

      {tab === "destinations" ? (
        <div className="space-y-4">
          {showCreateForm && (
            <DashboardPanel
              title="Add Karnataka Destination"
              description="Creates a new destination record linked to a Karnataka district without overwriting existing places."
            >
              <form onSubmit={handleCreateDestination} className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="dest-name">Destination Name *</Label>
                  <Input
                    id="dest-name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Badami Cave Temples"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="dest-district">District *</Label>
                  <select
                    id="dest-district"
                    value={newDistrictId}
                    onChange={(e) => setNewDistrictId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800"
                  >
                    {districts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="dest-locality">Locality / Taluk</Label>
                  <Input
                    id="dest-locality"
                    value={newLocality}
                    onChange={(e) => setNewLocality(e.target.value)}
                    placeholder="e.g. Badami, Bagalkot"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="dest-season">Best Time to Visit</Label>
                  <Input
                    id="dest-season"
                    value={newBestTime}
                    onChange={(e) => setNewBestTime(e.target.value)}
                    placeholder="e.g. October to March"
                  />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label htmlFor="dest-desc">Description *</Label>
                  <Textarea
                    id="dest-desc"
                    rows={3}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Authentic overview of the destination's heritage, nature, and visitor highlights..."
                  />
                </div>
                <div className="flex justify-end gap-2 md:col-span-2">
                  <Button type="button" variant="secondary" size="sm" onClick={() => setShowCreateForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={creating}>
                    {creating && <Loader2 className="size-3.5 animate-spin" />}
                    Create Destination
                  </Button>
                </div>
              </form>
            </DashboardPanel>
          )}

          <DashboardPanel contentClassName="p-3.5">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-5">
                <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                <Input
                  className="h-9 pl-9 text-xs"
                  placeholder="Search destination or locality..."
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setDestPage(1);
                  }}
                />
              </div>
              <select
                value={districtFilter}
                onChange={(e) => {
                  setDistrictFilter(e.target.value);
                  setDestPage(1);
                }}
                aria-label="Filter by district"
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 md:col-span-4"
              >
                <option value="all">All Districts</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setDestPage(1);
                }}
                aria-label="Filter by publication status"
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 md:col-span-3"
              >
                <option value="all">All Statuses</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </DashboardPanel>

          <DashboardPanel
            title="Karnataka Destinations"
            description="Activate, archive, feature, or inspect public pages without destructive deletion"
            contentClassName="p-0"
          >
            {loading ? (
              <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
                <Loader2 className="size-4 animate-spin text-[#126B45]" />
                Loading Karnataka destinations...
              </div>
            ) : destinations.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No destinations matched"
                  description="Adjust your search or filters to view Karnataka destinations."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Destination</th>
                      <th className="px-4 py-2.5">District</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Images</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {destinations.map((dest) => (
                      <tr key={dest.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="size-3.5 shrink-0 text-[#126B45]" />
                            <span className="font-semibold text-slate-900">{dest.name}</span>
                            {dest.is_featured && (
                              <Badge variant="gold" className="text-[10px]">
                                Featured
                              </Badge>
                            )}
                          </div>
                          {dest.locality && (
                            <p className="mt-0.5 text-[11px] text-slate-500">{dest.locality}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {dest.district_name ?? "Karnataka"}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              dest.publication_status === "published"
                                ? "forest"
                                : dest.publication_status === "archived"
                                  ? "sunset"
                                  : "gold"
                            }
                            className="capitalize"
                          >
                            {dest.publication_status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{dest.image_count} photo(s)</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 px-2 text-[11px]"
                              disabled={busyId === dest.id}
                              onClick={() => handleToggleFeatured(dest)}
                            >
                              <Star className="size-3" />
                              {dest.is_featured ? "Unfeature" : "Feature"}
                            </Button>
                            {dest.publication_status === "published" ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-7 px-2 text-[11px]"
                                disabled={busyId === dest.id}
                                onClick={() => handleDestinationStatus(dest, "archived")}
                              >
                                Deactivate
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="primary"
                                className="h-7 px-2 text-[11px]"
                                disabled={busyId === dest.id}
                                onClick={() => handleDestinationStatus(dest, "published")}
                              >
                                Activate
                              </Button>
                            )}
                            <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
                              <ImagePlus className="size-3" />
                              Photo
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                onChange={(e) => void handleDestinationImageUpload(dest, e)}
                              />
                            </label>
                            <Link
                              href={`/destinations/${dest.slug}`}
                              target="_blank"
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 px-2 text-[11px] font-medium text-[#126B45] hover:bg-slate-50"
                            >
                              View <ArrowUpRight className="size-3" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {destTotalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
                <span>
                  Page {destPage} of {destTotalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={destPage <= 1}
                    onClick={() => setDestPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={destPage >= destTotalPages}
                    onClick={() => setDestPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </DashboardPanel>
        </div>
      ) : tab === "attractions" ? (
        <div className="space-y-4">
          {showCreateAttrForm && (
            <DashboardPanel
              title="Add New Karnataka Tourist Attraction"
              description="Attractions automatically link to their parent destination and district across all pages, maps, and Trip Planner."
            >
              <form onSubmit={handleCreateAttraction} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <Label className="text-xs">Parent Destination *</Label>
                  <select
                    value={attrDestId}
                    onChange={(e) => setAttrDestId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                  >
                    {allDestinations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.district_name || "Karnataka"})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label className="text-xs">Attraction Name *</Label>
                  <Input
                    value={attrName}
                    onChange={(e) => setAttrName(e.target.value)}
                    placeholder="e.g., Badami Cave Temples"
                    className="mt-1 h-9 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Attraction Type</Label>
                  <select
                    value={attrType}
                    onChange={(e) => setAttrType(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                  >
                    <option value="landmark">Landmark / Monument</option>
                    <option value="temple">Temple / Heritage</option>
                    <option value="waterfall">Waterfall</option>
                    <option value="viewpoint">Hill / Viewpoint</option>
                    <option value="fort">Fort</option>
                    <option value="beach">Beach / Coast</option>
                    <option value="wildlife">Wildlife / Park</option>
                    <option value="museum">Museum / Craft</option>
                  </select>
                </div>
                <div>
                  <Label className="text-xs">Visiting Hours</Label>
                  <Input
                    value={attrHours}
                    onChange={(e) => setAttrHours(e.target.value)}
                    placeholder="e.g., 6:00 AM - 6:00 PM"
                    className="mt-1 h-9 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Entry Fees</Label>
                  <Input
                    value={attrFees}
                    onChange={(e) => setAttrFees(e.target.value)}
                    placeholder="e.g., INR 40 (Indians)"
                    className="mt-1 h-9 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Visit Duration (Minutes)</Label>
                  <Input
                    type="number"
                    min={15}
                    max={720}
                    value={attrMinutes}
                    onChange={(e) => setAttrMinutes(e.target.value)}
                    className="mt-1 h-9 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Latitude (Optional)</Label>
                  <Input
                    value={attrLat}
                    onChange={(e) => setAttrLat(e.target.value)}
                    placeholder="e.g., 15.9189"
                    className="mt-1 h-9 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Longitude (Optional)</Label>
                  <Input
                    value={attrLng}
                    onChange={(e) => setAttrLng(e.target.value)}
                    placeholder="e.g., 75.6854"
                    className="mt-1 h-9 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Short Summary</Label>
                  <Input
                    value={attrSummary}
                    onChange={(e) => setAttrSummary(e.target.value)}
                    placeholder="One-line highlight"
                    className="mt-1 h-9 text-xs"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <Label className="text-xs">Detailed Description *</Label>
                  <Textarea
                    rows={3}
                    value={attrDesc}
                    onChange={(e) => setAttrDesc(e.target.value)}
                    placeholder="Verified attraction overview, significance, and key visitor notes..."
                    className="mt-1 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setShowCreateAttrForm(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" variant="primary" disabled={creatingAttr}>
                    {creatingAttr && <Loader2 className="size-3.5 animate-spin" />}
                    Create &amp; Publish Attraction
                  </Button>
                </div>
              </form>
            </DashboardPanel>
          )}

          <DashboardPanel title={`Published & Draft Attractions (${attrTotal})`} contentClassName="p-0">
            {attrLoading ? (
              <div className="flex items-center gap-2 p-5 text-xs text-slate-500">
                <Loader2 className="size-4 animate-spin text-[#126B45]" />
                Loading tourist attractions...
              </div>
            ) : attractions.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="No tourist attractions recorded yet"
                  description="Add tourist attractions linked to existing destinations to power hierarchical browsing and itinerary generation."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Attraction</th>
                      <th className="px-4 py-2.5">Destination &amp; District</th>
                      <th className="px-4 py-2.5">Hours &amp; Duration</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attractions.map((attr) => (
                      <tr key={attr.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{attr.name}</p>
                          <p className="text-[11px] capitalize text-slate-500">
                            {attr.attraction_type.replace(/_/g, " ")}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <p>{attr.destination_name ?? "Destination"}</p>
                          <p className="text-[11px] text-slate-500">{attr.district_name ?? ""}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <p>{attr.visiting_hours || "Hours not listed"}</p>
                          <p className="text-[11px] text-slate-400">
                            ~{attr.estimated_visit_minutes ?? 90} min
                            {attr.entry_fees ? ` · ${attr.entry_fees}` : ""}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={attr.publication_status === "published" ? "forest" : "neutral"}>
                            {attr.publication_status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {attr.publication_status === "published" ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-7 px-2 text-[11px]"
                                disabled={busyId === attr.id}
                                onClick={() => void handleToggleAttractionStatus(attr, "archived")}
                              >
                                Archive
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="primary"
                                className="h-7 px-2 text-[11px]"
                                disabled={busyId === attr.id}
                                onClick={() => void handleToggleAttractionStatus(attr, "published")}
                              >
                                Publish
                              </Button>
                            )}
                            <Link
                              href={`/attractions/${attr.slug}`}
                              target="_blank"
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 px-2 text-[11px] font-medium text-[#126B45] hover:bg-slate-50"
                            >
                              View <ArrowUpRight className="size-3" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DashboardPanel>
        </div>
      ) : (
        <DashboardPanel
          title={`Tourism Service Categories (${categories.length})`}
          description="Activate or deactivate categories non-destructively. Existing businesses and services stay intact."
          contentClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Linked Businesses</th>
                  <th className="px-4 py-2.5">Services</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Layers className="size-3.5 text-[#126B45]" />
                        <span className="font-semibold text-slate-900">{cat.name}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{cat.description}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{cat.business_count}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {cat.published_service_count} published / {cat.total_service_count} total
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={cat.is_active ? "forest" : "neutral"}>
                        {cat.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant={cat.is_active ? "secondary" : "primary"}
                        className="h-7 px-2.5 text-xs"
                        disabled={busyId === cat.id}
                        onClick={() => handleToggleCategory(cat)}
                      >
                        {busyId === cat.id && <Loader2 className="size-3 animate-spin" />}
                        {cat.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashboardPanel>
      )}
    </div>
  );
}

export default function AdminCatalogPage() {
  return (
    <AdminGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Admin Console", href: "/admin" },
        { label: "Destinations & Categories" },
      ]}
    >
      {(ctx) => <AdminCatalogContent {...ctx} />}
    </AdminGuardShell>
  );
}
