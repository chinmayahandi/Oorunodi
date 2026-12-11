"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Loader2, User } from "lucide-react";

import { ErrorState } from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { uploadMediaAsset } from "@/services/storage.service";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function ProfilePhotoUploader() {
  const { accessToken, profile, refreshProfile } = useAuth();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [progress, setProgress] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    if (!ALLOWED_TYPES.has(file.type)) {
      setErrorMsg("Only JPEG, PNG, and WEBP images are allowed for profile photos.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrorMsg("Profile photo must be 5 MB or smaller.");
      return;
    }
    if (!accessToken) {
      setErrorMsg("Sign in to upload a profile photograph.");
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      await uploadMediaAsset(accessToken, {
        scope: "user_profile",
        file,
        onProgress: setProgress,
      });
      await refreshProfile();
      toast({
        title: "Profile photo updated",
        description: "Uploaded to Cloudinary and linked in Supabase.",
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not upload profile photograph."
      );
    } finally {
      setUploading(false);
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Profile Photograph (Cloudinary)</CardTitle>
        <CardDescription>
          Stored under <code className="font-mono text-xs">oorunodi/users/&lt;UUID&gt;/profile</code>{" "}
          with a 5 MB JPEG/PNG/WEBP limit.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {errorMsg && <ErrorState title="Upload rejected" message={errorMsg} />}

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex size-16 items-center justify-center overflow-hidden rounded-2xl border border-border bg-muted">
            {profile?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                className="size-full object-cover"
              />
            ) : (
              <User className="size-7 text-secondary-ink" />
            )}
          </div>

          <div className="space-y-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Choose profile photograph"
            />
            <Button
              variant="secondary"
              size="sm"
              disabled={uploading || !accessToken}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Uploading ({progress ?? 0}%)
                </>
              ) : (
                <>
                  <ImagePlus className="size-3.5" />
                  Upload Profile Photo
                </>
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
