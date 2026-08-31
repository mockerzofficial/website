import Link from "next/link";
import Image from "next/image";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatIDR } from "@/lib/constants";
import type { ProductCardData } from "@/lib/catalog";

export function ProductCard({ product }: { product: ProductCardData }) {
  const href = `/produk/${product.categorySlug}/${product.slug}`;

  return (
    <Card className="group flex flex-col overflow-hidden transition-shadow hover:shadow-[0_12px_32px_-16px_rgba(19,19,19,0.25)]">
      <Link href={href} className="relative block aspect-square overflow-hidden bg-paper">
        {product.thumbnailUrl ? (
          <Image
            src={product.thumbnailUrl}
            alt={product.name}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-ink-muted">
            No image
          </div>
        )}
        <div className="absolute left-3 top-3 flex gap-2">
          {product.isFeatured && <Badge tone="accent">Featured</Badge>}
          {!product.inStock && <Badge tone="danger">Out of stock</Badge>}
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {product.categoryName}
          </p>
          <Link href={href} className="font-display text-lg font-semibold text-ink">
            {product.name}
          </Link>
        </div>

        {product.colors.length > 0 && (
          <div className="flex items-center gap-1.5">
            {product.colors.slice(0, 6).map((c) => (
              <span
                key={c.name}
                title={c.name}
                className="h-4 w-4 rounded-full border border-ink/10"
                style={{ backgroundColor: c.hex }}
              />
            ))}
            {product.colors.length > 6 && (
              <span className="text-xs text-ink-muted">+{product.colors.length - 6}</span>
            )}
          </div>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-ink-muted">Starting from</p>
            <p className="font-display text-lg font-bold text-ink">
              {formatIDR(product.startingPrice)}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href={`/design/${product.slug}`}
              className="inline-flex h-9 items-center rounded-full bg-accent px-3.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent/90"
            >
              Design
            </Link>
            <Link
              href={href}
              className="inline-flex h-9 items-center rounded-full border border-ink/20 px-3.5 text-xs font-semibold text-ink transition-colors hover:border-ink"
            >
              View
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
