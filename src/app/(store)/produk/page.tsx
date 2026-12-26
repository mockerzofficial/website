import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { CatalogResults, type CatalogSearchParams } from "@/components/product/catalog-results";

export const metadata: Metadata = {
  title: "Shop All Products",
  description: "Browse the full MOCKERZ catalog of blank apparel ready for custom design.",
};

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<CatalogSearchParams>;
}) {
  const params = await searchParams;

  return (
    <Container className="flex flex-col gap-8 py-12 sm:py-16">
      <SectionHeading eyebrow="Catalog" title="All Products" />
      <CatalogResults searchParams={params} />
    </Container>
  );
}
