"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, MessageSquareReply, Star } from "lucide-react";

import { fetchBusinessReviews, fetchServiceReviews } from "@/services/phase8.service";
import type { PaginatedReviewsResponse, RatingSummaryOut, ReviewOut } from "@/types/phase8";
import type { PublicReviewItem } from "@/types/public";

interface ReviewsSectionProps {
  entityType: "service" | "business";
  entityId: string;
  initialReviews?: PublicReviewItem[];
  initialAverage?: number | null;
  initialCount?: number;
}

function buildInitialSummary(
  reviews: PublicReviewItem[],
  avg?: number | null,
  cnt?: number
): RatingSummaryOut {
  const dist: Record<string, number> = { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 };
  for (const r of reviews) {
    const key = String(Math.min(5, Math.max(1, Math.round(r.rating))));
    dist[key] = (dist[key] ?? 0) + 1;
  }
  const total = cnt ?? reviews.length;
  const computedAvg =
    avg !== null && avg !== undefined
      ? avg
      : reviews.length > 0
        ? Number((reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(2))
        : 0;
  return {
    average_rating: computedAvg,
    total_reviews: total,
    distribution: dist,
  };
}

export function ReviewsSection({
  entityType,
  entityId,
  initialReviews = [],
  initialAverage = null,
  initialCount = 0,
}: ReviewsSectionProps) {
  const [selectedStar, setSelectedStar] = useState<number | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PaginatedReviewsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const fetcher =
      entityType === "service"
        ? fetchServiceReviews(entityId, { rating: selectedStar, page, page_size: 6 })
        : fetchBusinessReviews(entityId, { rating: selectedStar, page, page_size: 6 });

    fetcher
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch(() => {
        // Keep initial SSR review data cleanly if background refresh fails
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [entityType, entityId, selectedStar, page]);

  const fallbackSummary = buildInitialSummary(initialReviews, initialAverage, initialCount);
  const summary = data?.summary ?? fallbackSummary;
  const items: Array<ReviewOut | PublicReviewItem> = data ? data.items : initialReviews;
  const totalPages = data?.total_pages ?? 1;

  if (summary.total_reviews === 0 && items.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[#172B24]">Verified Traveler Reviews</h2>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            No reviews yet
          </span>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Reviews appear here only after travelers complete verified bookings on OoruNodi.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div>
          <h2 className="text-lg font-semibold text-[#172B24]">Verified Traveler Reviews</h2>
          <div className="mt-2 flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-lg font-bold text-[#064E3B]">
              <Star className="size-4 fill-[#F5B700] text-[#F5B700]" />
              {summary.average_rating.toFixed(1)}
            </span>
            <div className="text-xs text-slate-600">
              <p className="font-semibold text-[#172B24]">
                {summary.total_reviews} verified{" "}
                {summary.total_reviews === 1 ? "review" : "reviews"}
              </p>
              <p>From completed paid bookings only</p>
            </div>
          </div>
        </div>

        {/* Rating Breakdown & Filter */}
        <div className="w-full max-w-xs space-y-1.5">
          {([5, 4, 3, 2, 1] as const).map((star) => {
            const count = summary.distribution[String(star)] ?? 0;
            const pct =
              summary.total_reviews > 0 ? Math.round((count / summary.total_reviews) * 100) : 0;
            const activeFilter = selectedStar === star;
            return (
              <button
                key={star}
                type="button"
                onClick={() => {
                  setPage(1);
                  setSelectedStar(activeFilter ? undefined : star);
                }}
                className={`flex w-full items-center gap-2 rounded-md px-1.5 py-0.5 text-left text-xs transition ${
                  activeFilter ? "bg-emerald-50 font-semibold text-[#064E3B]" : "hover:bg-slate-50"
                }`}
              >
                <span className="w-8 shrink-0">{star} ★</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#126B45] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 shrink-0 text-right text-slate-500">{count}</span>
              </button>
            );
          })}
          {selectedStar !== undefined && (
            <button
              type="button"
              onClick={() => {
                setSelectedStar(undefined);
                setPage(1);
              }}
              className="text-xs font-medium text-[#126B45] hover:underline"
            >
              Show all star ratings
            </button>
          )}
        </div>
      </div>

      {/* Review List */}
      <div className="mt-5 space-y-4">
        {loading && items.length === 0 && (
          <p className="text-xs text-slate-500">Loading verified reviews...</p>
        )}

        {items.map((rev) => (
          <article
            key={rev.id}
            className="oon-fade-up rounded-xl border border-slate-100 bg-[#F8FAF9] p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-[#172B24] shadow-2xs">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`size-3 transition-transform duration-150 ${
                          i < rev.rating ? "fill-[#F5B700] text-[#F5B700]" : "text-slate-200"
                        }`}
                      />
                    ))}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-[#126B45]">
                    <BadgeCheck className="size-3" />
                    Verified Booking
                    {rev.is_sandbox_booking ? " (Sandbox)" : ""}
                  </span>
                </div>
                {rev.title && (
                  <h3 className="mt-2 text-sm font-semibold text-[#172B24]">{rev.title}</h3>
                )}
              </div>
              <div className="text-right text-[11px] text-slate-500">
                <p className="font-medium text-slate-700">
                  {rev.reviewer_name || "Verified Traveler"}
                </p>
                <p>{new Date(rev.created_at).toLocaleDateString("en-IN")}</p>
              </div>
            </div>

            {rev.comment && (
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{rev.comment}</p>
            )}

            {rev.images && rev.images.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {rev.images.map((img) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={img.id}
                    src={img.secure_url}
                    alt="Verified traveler photo"
                    className="h-16 w-20 rounded-lg border border-slate-200 object-cover"
                    loading="lazy"
                  />
                ))}
              </div>
            )}

            {rev.business_response && (
              <div className="mt-3 rounded-lg border-l-2 border-[#126B45] bg-white p-3 text-xs text-slate-700">
                <p className="mb-1 inline-flex items-center gap-1 font-semibold text-[#064E3B]">
                  <MessageSquareReply className="size-3.5" />
                  Partner Response
                </p>
                <p>{rev.business_response}</p>
              </div>
            )}
          </article>
        ))}
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-slate-500">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
