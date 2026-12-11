"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/skeleton";
import type { TourismMapProps } from "@/components/public/TourismMap";

const DynamicLeafletMap = dynamic(() => import("@/components/public/TourismMap"), {
  ssr: false,
  loading: () => <Skeleton className="h-[420px] w-full rounded-2xl" />,
});

export function TourismMapWrapper(props: TourismMapProps) {
  return <DynamicLeafletMap {...props} />;
}
