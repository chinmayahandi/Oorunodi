import type { Metadata } from "next";

import { Container } from "@/components/common/Container";
import { SectionHeading } from "@/components/common/SectionHeading";
import { PublicCategoryCard } from "@/components/public/TourismCards";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { SERVICE_CATEGORIES } from "@/constants/categories";
import { getPublicCategories } from "@/services/public.service";
import type { PublicCategoryItem } from "@/types/public";

export const metadata: Metadata = {
  title: "Eight Tourism Service Categories",
  description:
    "Explore Karnataka's eight local tourism service categories: Accommodation, Tourist Guides, Cultural Activities, Local Food, Adventure, Transportation, Handicrafts, and Rural Tourism.",
  alternates: { canonical: "/categories" },
};

export const dynamic = "force-dynamic";

export default async function CategoriesIndexPage() {
  const apiCategories = await getPublicCategories();
  const categories: PublicCategoryItem[] =
    apiCategories.length > 0
      ? apiCategories
      : SERVICE_CATEGORIES.map((c, idx) => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
          name_kn: c.nameKn,
          description: c.description,
          icon_name: c.iconName,
          display_order: idx + 1,
          published_service_count: 0,
        }));

  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-10">
        <div className="space-y-4">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Service Categories" }]} />
          <SectionHeading
            eyebrow="Unified OoruNodi Taxonomy"
            title="Tourism Service Categories"
            titleKn="ಕರ್ನಾಟಕದ ಎಂಟು ಪ್ರವಾಸಿ ಸೇವಾ ವಿಭಾಗಗಳು"
            description="Browse all eight approved local tourism service categories. Only services published by verified local businesses appear publicly."
          />
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((cat) => (
            <PublicCategoryCard key={cat.slug} category={cat} />
          ))}
        </div>
      </Container>
    </div>
  );
}
