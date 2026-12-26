import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { getCatalogProducts } from "@/lib/catalog";
import { formatIDR } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Start Designing",
  description: "Pick a product to open the MOCKERZ apparel designer.",
};

export default async function DesignPickerPage() {
  const products = await getCatalogProducts({ sort: "recommended" });

  return (
    <Container className="flex flex-col gap-8 py-12 sm:py-16">
      <SectionHeading
        eyebrow="Design Studio"
        title="What are you designing today?"
        description="Choose a product to open the canvas. You can change color and size inside the designer."
      />
      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
        {products.map((p) => (
          <Link
            key={p.id}
            href={`/design/${p.slug}`}
            className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-paper-raised transition-colors hover:border-ink/30"
          >
            <div className="relative aspect-square bg-paper">
              {p.thumbnailUrl && (
                <Image
                  src={p.thumbnailUrl}
                  alt={p.name}
                  fill
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                  sizes="(min-width: 1024px) 25vw, 50vw"
                />
              )}
            </div>
            <div className="flex flex-col gap-1 p-4">
              <span className="font-display text-base font-semibold text-ink">{p.name}</span>
              <span className="text-sm text-ink-muted">From {formatIDR(p.startingPrice)}</span>
            </div>
          </Link>
        ))}
      </div>
    </Container>
  );
}
