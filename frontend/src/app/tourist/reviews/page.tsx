"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, ImagePlus, Loader2, Pencil, Star, Trash2 } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DashboardPageHeader, DashboardPanel } from "@/components/dashboard/DashboardPrimitives";
import {
  TouristGuardShell,
  type TouristSessionContextValue,
} from "@/components/tourist/TouristGuardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  createVerifiedReview,
  deleteVerifiedReview,
  fetchEligibleReviewBookings,
  fetchMyReviews,
  updateVerifiedReview,
} from "@/services/phase8.service";
import { uploadMediaAsset } from "@/services/storage.service";
import type { EligibleReviewBookingOut, ReviewOut } from "@/types/phase8";

interface UploadedPhotoRef {
  cloudinary_asset_id: string;
  cloudinary_public_id: string;
  secure_url: string;
}

function TouristReviewsContent({ accessToken }: TouristSessionContextValue) {
  const { toast } = useToast();
  const [eligible, setEligible] = useState<EligibleReviewBookingOut[]>([]);
  const [reviews, setReviews] = useState<ReviewOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create form state
  const [selectedBookingId, setSelectedBookingId] = useState("");
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [photos, setPhotos] = useState<UploadedPhotoRef[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editTitle, setEditTitle] = useState("");
  const [editComment, setEditComment] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [eligRes, revRes] = await Promise.all([
        fetchEligibleReviewBookings(accessToken),
        fetchMyReviews(accessToken),
      ]);
      const pendingEligible = eligRes.data.filter((b) => !b.already_reviewed);
      setEligible(pendingEligible);
      setReviews(revRes.data);
      if (pendingEligible.length > 0 && !selectedBookingId) {
        setSelectedBookingId(pendingEligible[0]!.booking_id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load your reviews.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, selectedBookingId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || photos.length >= 4) return;
    setUploadingPhoto(true);
    try {
      const res = await uploadMediaAsset(accessToken, {
        scope: "review_image",
        file,
      });
      if (res.data.secure_url) {
        setPhotos((prev) => [
          ...prev,
          {
            cloudinary_asset_id: res.data.cloudinary_asset_id,
            cloudinary_public_id: res.data.cloudinary_public_id,
            secure_url: res.data.secure_url!,
          },
        ]);
      }
    } catch (err) {
      toast({
        title: "Photo upload failed",
        description: err instanceof Error ? err.message : "Could not upload review photo.",
        variant: "error",
      });
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBookingId) return;
    setSubmitting(true);
    try {
      await createVerifiedReview(
        {
          booking_id: selectedBookingId,
          rating,
          title: title.trim(),
          comment: comment.trim(),
          images: photos,
        },
        accessToken
      );
      toast({ title: "Review published", description: "Thank you for sharing verified feedback." });
      setTitle("");
      setComment("");
      setPhotos([]);
      setSelectedBookingId("");
      await loadData();
    } catch (err) {
      toast({
        title: "Could not submit review",
        description: err instanceof Error ? err.message : "Please check your review inputs.",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateSave(reviewId: string) {
    try {
      await updateVerifiedReview(
        reviewId,
        { rating: editRating, title: editTitle.trim(), comment: editComment.trim() },
        accessToken
      );
      toast({ title: "Review updated" });
      setEditingId(null);
      await loadData();
    } catch (err) {
      toast({
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not update review.",
        variant: "error",
      });
    }
  }

  async function handleDelete(reviewId: string) {
    try {
      await deleteVerifiedReview(reviewId, accessToken);
      toast({ title: "Review removed" });
      await loadData();
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete review.",
        variant: "error",
      });
    }
  }

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="My Verified Reviews"
        description="Only completed and paid OoruNodi bookings are eligible for posting traveler reviews."
        actions={
          <Button variant="secondary" size="sm" asChild>
            <Link href="/tourist/bookings">My Trips</Link>
          </Button>
        }
      />

      {errorMsg && <ErrorState title="Reviews Error" message={errorMsg} />}

      {/* Eligible Bookings Review Composer */}
      <DashboardPanel title="Write a Verified Review" contentClassName="p-5">
        {loading ? (
          <p className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin text-[#126B45]" />
            Checking completed trips...
          </p>
        ) : eligible.length === 0 ? (
          <EmptyState
            title="No completed trips awaiting review"
            description="After checking in via QR and completing a paid booking on OoruNodi, you can submit one verified review here."
          />
        ) : (
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Completed Booking
                </label>
                <select
                  value={selectedBookingId}
                  onChange={(e) => setSelectedBookingId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#172B24]"
                >
                  {eligible.map((b) => (
                    <option key={b.booking_id} value={b.booking_id}>
                      {b.service_title} ({b.booking_ref})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Rating</label>
                <div className="flex items-center gap-1.5 pt-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} stars`}
                      className="rounded-lg border border-slate-200 p-1.5 hover:bg-emerald-50"
                    >
                      <Star
                        className={`size-4 ${
                          star <= rating ? "fill-[#F5B700] text-[#F5B700]" : "text-slate-300"
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs font-semibold text-[#172B24]">{rating}/5</span>
                </div>
              </div>
            </div>

            <Input
              label="Headline"
              placeholder="Summarize your experience"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={2}
              maxLength={120}
            />

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Your Experience (minimum 10 characters)
              </label>
              <Textarea
                rows={3}
                placeholder="Share helpful details about service quality, hospitality, and location..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                required
                minLength={10}
                maxLength={2000}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAF9] px-3 py-2 text-xs font-medium text-[#172B24] hover:border-[#126B45]">
                <ImagePlus className="size-3.5 text-[#126B45]" />
                {uploadingPhoto ? "Uploading..." : `Add Photo (${photos.length}/4)`}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploadingPhoto || photos.length >= 4}
                  onChange={handlePhotoUpload}
                />
              </label>
              {photos.map((p, idx) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={p.cloudinary_asset_id || idx}
                  src={p.secure_url}
                  alt="Uploaded review preview"
                  className="h-10 w-14 rounded-lg border border-slate-200 object-cover"
                />
              ))}
            </div>

            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? "Submitting..." : "Publish Verified Review"}
            </Button>
          </form>
        )}
      </DashboardPanel>

      {/* Submitted Reviews */}
      <DashboardPanel title={`Published Reviews (${reviews.length})`} contentClassName="p-5">
        {reviews.length === 0 ? (
          <p className="text-xs text-slate-500">You have not published any reviews yet.</p>
        ) : (
          <div className="space-y-4">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-xl border border-slate-200 bg-[#F8FAF9] p-4 text-xs"
              >
                {editingId === rev.id ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button key={s} type="button" onClick={() => setEditRating(s)}>
                          <Star
                            className={`size-4 ${
                              s <= editRating ? "fill-[#F5B700] text-[#F5B700]" : "text-slate-300"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <Input
                      label="Headline"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                    />
                    <Textarea
                      rows={3}
                      value={editComment}
                      onChange={(e) => setEditComment(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => void handleUpdateSave(rev.id)}>
                        Save Changes
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#172B24]">
                          {rev.service_title || "Verified Service"}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#126B45]">{rev.rating}/5 ★</span>
                          <Badge variant="forest" className="text-[10px]">
                            <BadgeCheck className="mr-1 size-3" />
                            {rev.booking_ref}
                            {rev.is_sandbox_booking ? " · Sandbox" : ""}
                          </Badge>
                          <Badge variant="neutral" className="text-[10px]">
                            {rev.moderation_status}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setEditingId(rev.id);
                            setEditRating(rev.rating);
                            setEditTitle(rev.title ?? "");
                            setEditComment(rev.comment ?? "");
                          }}
                        >
                          <Pencil className="size-3" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="text-red-600"
                          onClick={() => void handleDelete(rev.id)}
                        >
                          <Trash2 className="size-3" />
                          Delete
                        </Button>
                      </div>
                    </div>
                    {rev.title && (
                      <p className="mt-2 font-semibold text-slate-900">{rev.title}</p>
                    )}
                    {rev.comment && <p className="mt-1 text-slate-700">{rev.comment}</p>}
                    {rev.business_response && (
                      <div className="mt-2.5 rounded-lg border-l-2 border-[#126B45] bg-white p-2.5 text-slate-700">
                        <strong className="text-[#064E3B]">Partner Reply:</strong>{" "}
                        {rev.business_response}
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}

export default function TouristReviewsPage() {
  return (
    <TouristGuardShell
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Tourist Account", href: "/tourist" },
        { label: "My Reviews" },
      ]}
    >
      {(ctx) => <TouristReviewsContent {...ctx} />}
    </TouristGuardShell>
  );
}
