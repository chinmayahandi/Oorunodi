import type { MetadataRoute } from "next";

import { env } from "@/config/env";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import {
  getPublicBusinesses,
  getPublicDestinations,
  getPublicDistricts,
  getPublicEvents,
  getPublicServices,
} from "@/services/public.service";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = env.appUrl.replace(/\/$/, "");
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/explore",
    "/districts",
    "/destinations",
    "/categories",
    "/businesses",
    "/culture",
    "/events",
    "/search",
    "/map",
    "/about",
    "/contact",
    "/faq",
    "/privacy",
    "/terms",
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: now,
    changeFrequency: path === "" ? "daily" : "weekly",
    priority: path === "" ? 1.0 : 0.8,
  }));

  const categoryRoutes: MetadataRoute.Sitemap = SERVICE_CATEGORIES.map((cat) => ({
    url: `${baseUrl}/categories/${cat.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.75,
  }));

  try {
    const [districts, destinations, businesses, services, events] = await Promise.all([
      getPublicDistricts({ page_size: 40 }),
      getPublicDestinations({ page_size: 50 }),
      getPublicBusinesses({ page_size: 50 }),
      getPublicServices({ page_size: 50 }),
      getPublicEvents({ page_size: 50 }),
    ]);

    const dynamicRoutes: MetadataRoute.Sitemap = [
      ...(districts?.items ?? []).map((d) => ({
        url: `${baseUrl}/districts/${d.slug}`,
        lastModified: now,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
      ...(destinations?.items ?? []).map((d) => ({
        url: `${baseUrl}/destinations/${d.slug}`,
        lastModified: now,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      })),
      ...(businesses?.items ?? []).map((b) => ({
        url: `${baseUrl}/businesses/${b.slug}`,
        lastModified: now,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
      ...(services?.items ?? []).map((s) => ({
        url: `${baseUrl}/services/${s.slug}`,
        lastModified: now,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
      ...(events?.items ?? []).map((e) => ({
        url: `${baseUrl}/events/${e.slug}`,
        lastModified: now,
        changeFrequency: "weekly" as const,
        priority: 0.65,
      })),
    ];

    return [...staticRoutes, ...categoryRoutes, ...dynamicRoutes];
  } catch {
    return [...staticRoutes, ...categoryRoutes];
  }
}
