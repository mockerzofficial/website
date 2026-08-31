import Link from "next/link";
import { CatalogFilters } from "./catalog-filters";
import { ProductCard } from "./product-card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  getAllColors,
  getAllSizes,
  getCatalogProducts,
  type CatalogFilters as CatalogFiltersType,
} from "@/lib/catalog";

export type CatalogSearchParams = {
  q?: string;
  colors?: string;
  sizes?: string;
  minPrice?: string;
  maxPrice?: string;
  sort?: string;
};

const SORT_VALUES = ["recommended", "newest", "price-asc", "price-desc", "best-seller"] as const;

export async function CatalogResults({
  categorySlug,
  searchParams,
}: {
  categorySlug?: string;
  searchParams: CatalogSearchParams;
}) {
  const filters: CatalogFiltersType = {
    category: categorySlug,
    q: searchParams.q,
    colors: searchParams.colors?.split(",").filter(Boolean),
    sizes: searchParams.sizes?.split(",").filter(Boolean),
    minPrice: searchParams.minPrice ? Number(searchParams.minPrice) : undefined,
    maxPrice: searchParams.maxPrice ? Number(searchParams.maxPrice) : undefined,
    sort: SORT_VALUES.includes(searchParams.sort as (typeof SORT_VALUES)[number])
      ? (searchParams.sort as CatalogFiltersType["sort"])
      : "recommended",
  };

  const [products, colors, sizes] = await Promise.all([
    getCatalogProducts(filters),
    getAllColors(),
    getAllSizes(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <CatalogFilters options={{ colors, sizes }} />

      {products.length === 0 ? (
        <EmptyState
          title="No products match these filters"
          description="Try clearing a filter, or browse the full catalog."
          action={
            <Link href="/produk" className="text-sm font-semibold text-accent underline underline-offset-4">
              View all products
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
