"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/input";

type FilterOptions = {
  colors: { name: string; hexCode: string }[];
  sizes: { label: string }[];
};

const SORT_OPTIONS = [
  { value: "recommended", label: "Recommended" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "best-seller", label: "Best Seller" },
];

export function CatalogFilters({ options }: { options: FilterOptions }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [minPrice, setMinPrice] = useState(searchParams.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") ?? "");

  const activeColors = new Set((searchParams.get("colors") ?? "").split(",").filter(Boolean));
  const activeSizes = new Set((searchParams.get("sizes") ?? "").split(",").filter(Boolean));
  const sort = searchParams.get("sort") ?? "recommended";

  function pushParams(mutate: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    mutate(params);
    startTransition(() => router.push(`${pathname}?${params.toString()}`));
  }

  function toggleInSet(key: string, value: string, active: Set<string>) {
    pushParams((params) => {
      const next = new Set(active);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      if (next.size > 0) params.set(key, Array.from(next).join(","));
      else params.delete(key);
    });
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    pushParams((params) => {
      if (q) params.set("q", q);
      else params.delete("q");
    });
  }

  function applyPriceRange() {
    pushParams((params) => {
      if (minPrice) params.set("minPrice", minPrice);
      else params.delete("minPrice");
      if (maxPrice) params.set("maxPrice", maxPrice);
      else params.delete("maxPrice");
    });
  }

  function clearAll() {
    setQ("");
    setMinPrice("");
    setMaxPrice("");
    router.push(pathname);
  }

  const hasActiveFilters =
    q || minPrice || maxPrice || activeColors.size > 0 || activeSizes.size > 0;

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submitSearch} className="relative">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search products, SKU, category..."
          className="pl-10"
        />
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          {isPending ? "Updating..." : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Sort</span>
          <Select
            value={sort}
            onChange={(e) => pushParams((p) => p.set("sort", e.target.value))}
            className="w-auto"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Color</span>
          <div className="flex flex-wrap gap-2">
            {options.colors.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => toggleInSet("colors", c.name, activeColors)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  activeColors.has(c.name)
                    ? "border-ink bg-ink text-paper"
                    : "border-border text-ink-soft hover:border-border-strong"
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-ink/10"
                  style={{ backgroundColor: c.hexCode }}
                />
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Size</span>
          <div className="flex flex-wrap gap-2">
            {options.sizes.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => toggleInSet("sizes", s.label, activeSizes)}
                className={`h-8 min-w-8 rounded-full border px-2.5 text-xs font-semibold transition-colors ${
                  activeSizes.has(s.label)
                    ? "border-ink bg-ink text-paper"
                    : "border-border text-ink-soft hover:border-border-strong"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Price (IDR)
          </span>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={0}
              placeholder="Min"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              onBlur={applyPriceRange}
              className="text-sm"
            />
            <span className="text-ink-muted">–</span>
            <Input
              type="number"
              min={0}
              placeholder="Max"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              onBlur={applyPriceRange}
              className="text-sm"
            />
          </div>
        </div>
      </div>

      {hasActiveFilters ? (
        <button
          type="button"
          onClick={clearAll}
          className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-ink-muted hover:text-ink"
        >
          <X size={14} /> Clear all filters
        </button>
      ) : null}
    </div>
  );
}
