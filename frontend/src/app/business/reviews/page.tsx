"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Loader2, MessageSquareReply, Star } from "lucide-react";

import {
  BusinessGuardShell,
  type BusinessSessionContextValue,
} from "@/components/business/BusinessGuardShell";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import {
  DashboardPageHeader,
  DashboardPanel,
  DashboardStatCard,
} from "@/components/dashboard/DashboardPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { fetchOwnerReviews, replyToOwnerReview } from "@/services/phase8.service";
import type { PaginatedReviewsResponse } from "@/types/phase8";

function BusinessReviewsContent({ accessToken }: BusinessSessionContextValue) {
  const { toast } = useToast();
  const [ratingFilter, setRatingFilter] = useState<number | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PaginatedReviewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchOwnerReviews(accessToken, {
        rating: ratingFilter,
        page,
        page_size: 10,
      });
      setData(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load customer reviews.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, ratingFilter, page]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  async function handleReplySubmit(reviewId: string) {
    const text = (replyDrafts[reviewId] ?? "").trim();
    if (text.length < 2) return;
    setReplyingId(reviewId);
    try {
      await replyToOwnerReview(reviewId, text, accessToken);
      toast({ title: "Response saved", description: "Your reply is now visible publicly." });
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: "" }));
      await loadReviews();
    } catch (err) {
      toast({
        title: "Reply failed",
        description: err instanceof Error ? err.message : "Could not post response.",
        variant: "error",
      });
    } finally {
      setReplyingId(null);
    }
  }

  const summary = data?.summary;
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Customer Reviews & Feedback"
        description="Respond professionally to verified guest feedback. Verified reviews cannot be deleted by partners to protect traveler trust."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <DashboardStatCard
          label="Average Rating"
          value={summary && summary.total_reviews > 0 ? `${summary.average_rating.toFixed(1)} ★` : "No reviews yet"}
        />
        <DashboardStatCard label="Published Reviews" value={summary?.total_reviews ?? 0} />
        <DashboardStatCard
          label="5-Star Share"
          value={
            summary && summary.total_reviews > 0
              ? `${Math.round(((summary.distribution["5"] ?? 0) / summary.total_reviews) * 100)}%`
              : "—"
          }
        />
      </div>

      {errorMsg && <ErrorState title="Reviews Error" message={errorMsg} />}

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={ratingFilter === undefined ? "primary" : "secondary"}
          onClick={() => {
            setRatingFilter(undefined);
            setPage(1);
          }}
        >
          All Ratings
        </Button>
        {[5, 4, 3, 2, 1].map((s) => (
          <Button
            key={s}
            size="sm"
            variant={ratingFilter === s ? "primary" : "secondary"}
            onClick={() => {
              setRatingFilter(s);
              setPage(1);
            }}
          >
            {s} ★ ({summary?.distribution[String(s)] ?? 0})
          </Button>
        ))}
      </div>

      <DashboardPanel title="Verified Guest Feedback" contentClassName="p-5">
        {loading ? (
          <p className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Loading feedback...
          </p>
        ) : items.length === 0 ? (
          <EmptyState
            title="No reviews match this filter yet"
            description="Verified reviews will appear here after travelers complete paid bookings for your published services."
          />
        ) : (
          <div className="space-y-4">
            {items.map((rev) => (
              <div key={rev.id} className="rounded-xl border border-slate-200 bg-[#F8FAF9] p-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#172B24]">
                      {rev.service_title || "Service"}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#126B45]">
                        <Star className="size-3.5 fill-[#F5B700] text-[#F5B700]" />
                        {rev.rating}/5
                      </span>
                      <Badge variant="forest" className="text-[10px]">
                        <BadgeCheck className="mr-1 size-3" />
                        {rev.booking_ref || "Verified"}
                      </Badge>
                      <span className="text-slate-500">
                        by {rev.reviewer_name || "Traveler"} on{" "}
                        {new Date(rev.created_at).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>

                {rev.title && <p className="mt-2 font-semibold text-slate-900">{rev.title}</p>}
                {rev.comment && <p className="mt-1 text-slate-700">{rev.comment}</p>}

                {rev.business_response && (
                  <div className="mt-3 rounded-lg border-l-2 border-[#126B45] bg-white p-3 text-slate-700">
                    <p className="mb-1 inline-flex items-center gap-1 font-semibold text-[#064E3B]">
                      <MessageSquareReply className="size-3.5" />
                      Your Published Reply
                    </p>
                    <p>{rev.business_response}</p>
                  </div>
                )}

                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <Textarea
                    rows={2}
                    placeholder={
                      rev.business_response ? "Update your response..." : "Write a helpful partner reply..."
                    }
                    value={replyDrafts[rev.id] ?? ""}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                    }
                    className="flex-1 bg-white text-xs"
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={replyingId === rev.id || (replyDrafts[rev.id] ?? "").trim().length < 2}
                    onClick={() => void handleReplySubmit(rev.id)}
                    className="self-start sm:self-end"
                  >
                    {replyingId === rev.id ? "Saving..." : rev.business_response ? "Update Reply" : "Post Reply"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {(data?.total_pages ?? 1) > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span>
              Page {page} of {data?.total_pages ?? 1}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= (data?.total_pages ?? 1)}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export default function BusinessReviewsPage() {
  return (
    <BusinessGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Business Portal", href: "/business" },
        { label: "Customer Reviews" },
      ]}
    >
      {(ctx) => <BusinessReviewsContent {...ctx} />}
    </BusinessGuardShell>
  );
}
