"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Heart, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  fetchTouristSavedIds,
  removeTouristDestination,
  removeTouristService,
  saveTouristDestination,
  saveTouristService,
} from "@/services/dashboard.service";

interface SavedIdsState {
  loadedForToken: string | null;
  destinationIds: Set<string>;
  serviceIds: Set<string>;
}

const savedStore: SavedIdsState = {
  loadedForToken: null,
  destinationIds: new Set(),
  serviceIds: new Set(),
};

let inflightPromise: Promise<void> | null = null;
let inflightToken: string | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

async function ensureLoaded(accessToken: string) {
  if (savedStore.loadedForToken === accessToken) return;
  if (inflightPromise && inflightToken === accessToken) {
    return inflightPromise;
  }
  inflightToken = accessToken;
  inflightPromise = fetchTouristSavedIds(accessToken)
    .then((res) => {
      savedStore.loadedForToken = accessToken;
      savedStore.destinationIds = new Set(res.data.destination_ids);
      savedStore.serviceIds = new Set(res.data.service_ids);
      notifyListeners();
    })
    .catch(() => {
      savedStore.loadedForToken = accessToken;
    })
    .finally(() => {
      inflightPromise = null;
    });
  return inflightPromise;
}

export function resetSavedItemsClientCache() {
  savedStore.loadedForToken = null;
  savedStore.destinationIds = new Set();
  savedStore.serviceIds = new Set();
  notifyListeners();
}

export function SaveToggleButton({
  itemType,
  itemId,
  itemTitle,
  variant = "icon",
  className,
}: {
  itemType: "destination" | "service";
  itemId: string;
  itemTitle?: string;
  variant?: "icon" | "button";
  className?: string;
}) {
  const router = useRouter();
  const { accessToken, profile } = useAuth();
  const { toast } = useToast();
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState(false);

  const isTourist = Boolean(accessToken && profile?.roles.includes("tourist"));

  useEffect(() => {
    const cb = () => setTick((t) => t + 1);
    listeners.add(cb);
    if (isTourist && accessToken) {
      void ensureLoaded(accessToken);
    }
    return () => {
      listeners.delete(cb);
    };
  }, [accessToken, isTourist]);

  // Do not show tourist bookmark controls for non-tourist authenticated sessions (admin/owner)
  if (accessToken && profile && !isTourist) {
    return null;
  }

  const isSaved =
    isTourist &&
    (itemType === "destination"
      ? savedStore.destinationIds.has(itemId)
      : savedStore.serviceIds.has(itemId));

  const handleToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!accessToken || !isTourist) {
      toast({
        title: "Sign in to save places",
        description: "Sign in with your tourist account to save Karnataka destinations and services.",
      });
      router.push("/login");
      return;
    }

    setBusy(true);
    try {
      const res =
        itemType === "destination"
          ? isSaved
            ? await removeTouristDestination(accessToken, itemId)
            : await saveTouristDestination(accessToken, itemId)
          : isSaved
            ? await removeTouristService(accessToken, itemId)
            : await saveTouristService(accessToken, itemId);

      savedStore.destinationIds = new Set(res.data.destination_ids);
      savedStore.serviceIds = new Set(res.data.service_ids);
      notifyListeners();

      toast({
        title: isSaved ? "Removed from saved" : "Saved to your list",
        description: itemTitle
          ? `${itemTitle} ${isSaved ? "removed from" : "added to"} your saved collection.`
          : undefined,
        variant: isSaved ? "default" : "success",
      });
    } catch (err) {
      toast({
        title: "Could not update saved list",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  if (variant === "button") {
    return (
      <Button
        type="button"
        variant={isSaved ? "primary" : "secondary"}
        size="sm"
        disabled={busy}
        onClick={handleToggle}
        className={className}
      >
        {busy ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Bookmark
            className={cn(
              "size-3.5 transition-transform duration-150",
              isSaved && "oon-pop-subtle fill-current"
            )}
          />
        )}
        {isSaved ? "Saved" : "Save"}
      </Button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={busy}
      aria-label={isSaved ? `Remove ${itemTitle ?? "item"} from saved` : `Save ${itemTitle ?? "item"}`}
      title={isSaved ? "Remove from saved" : "Save to favorites"}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-full border border-white/60 bg-white/90 text-slate-700 shadow-xs backdrop-blur-xs transition-all duration-150 hover:scale-105 hover:bg-white hover:text-[#126B45] active:scale-95",
        isSaved && "border-[#126B45]/30 bg-white text-[#126B45]",
        className
      )}
    >
      {busy ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <Heart
          className={cn(
            "size-4 transition-transform duration-150",
            isSaved && "oon-pop-subtle fill-[#126B45] text-[#126B45]"
          )}
        />
      )}
    </button>
  );
}
