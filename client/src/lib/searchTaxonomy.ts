import { CATEGORY_EXPLORER_DATA, MainCategory, ServiceGroup } from "@/app/_shared/components/category/categoryNavigationData";
import { LucideIcon } from "lucide-react";

export interface TaxonomyCategoryItem {
  type: "category";
  id: string;
  name: string;
  slug: string;
  desc: string;
  icon: LucideIcon;
  popularServices: string[];
}

export interface TaxonomyServiceItem {
  type: "service";
  id: string;
  name: string;
  categoryName: string;
  categorySlug: string;
  groupTitle: string;
  badge?: string;
  categoryIcon: LucideIcon;
}

export interface SearchTaxonomyResults {
  categories: TaxonomyCategoryItem[];
  services: TaxonomyServiceItem[];
}

// Pre-flatten services once for super-fast in-memory lookup
const ALL_SERVICES: TaxonomyServiceItem[] = [];

CATEGORY_EXPLORER_DATA.forEach((cat) => {
  cat.groups.forEach((grp) => {
    grp.services.forEach((serviceName) => {
      ALL_SERVICES.push({
        type: "service",
        id: `${cat.slug}-${serviceName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        name: serviceName,
        categoryName: cat.name,
        categorySlug: cat.slug,
        groupTitle: grp.title,
        badge: grp.badge,
        categoryIcon: cat.icon,
      });
    });
  });
});

export function searchTaxonomy(query: string, maxCategories = 4, maxServices = 6): SearchTaxonomyResults {
  const trimmed = query.trim().toLowerCase();

  if (!trimmed) {
    // When query is empty, return top featured categories and popular services
    const topCategories: TaxonomyCategoryItem[] = CATEGORY_EXPLORER_DATA.slice(0, maxCategories).map((cat) => ({
      type: "category",
      id: cat.slug,
      name: cat.name,
      slug: cat.slug,
      desc: cat.desc,
      icon: cat.icon,
      popularServices: cat.popularServices,
    }));

    // Pick top popular services from categories
    const popularServices: TaxonomyServiceItem[] = [];
    for (const cat of CATEGORY_EXPLORER_DATA) {
      for (const pop of cat.popularServices) {
        if (popularServices.length >= maxServices) break;
        popularServices.push({
          type: "service",
          id: `pop-${cat.slug}-${pop.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          name: pop,
          categoryName: cat.name,
          categorySlug: cat.slug,
          groupTitle: "Popular",
          categoryIcon: cat.icon,
        });
      }
      if (popularServices.length >= maxServices) break;
    }

    return {
      categories: topCategories,
      services: popularServices,
    };
  }

  // Filter categories matching name, description, or slug
  const matchedCategories: TaxonomyCategoryItem[] = [];
  for (const cat of CATEGORY_EXPLORER_DATA) {
    if (
      cat.name.toLowerCase().includes(trimmed) ||
      cat.desc.toLowerCase().includes(trimmed) ||
      cat.slug.toLowerCase().includes(trimmed)
    ) {
      matchedCategories.push({
        type: "category",
        id: cat.slug,
        name: cat.name,
        slug: cat.slug,
        desc: cat.desc,
        icon: cat.icon,
        popularServices: cat.popularServices,
      });
      if (matchedCategories.length >= maxCategories) break;
    }
  }

  // Filter services matching service name or group title
  const matchedServices: TaxonomyServiceItem[] = [];
  const seenServiceNames = new Set<string>();

  for (const item of ALL_SERVICES) {
    if (seenServiceNames.has(item.name.toLowerCase())) continue;

    if (item.name.toLowerCase().includes(trimmed) || item.groupTitle.toLowerCase().includes(trimmed)) {
      matchedServices.push(item);
      seenServiceNames.add(item.name.toLowerCase());
      if (matchedServices.length >= maxServices) break;
    }
  }

  return {
    categories: matchedCategories,
    services: matchedServices,
  };
}
