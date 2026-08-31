import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { CatalogResults, type CatalogSearchParams } from "@/components/product/catalog-results";
import { prisma } from "@/lib/prisma";

type Params = { category: string };

async function getCategory(slug: string) {
  return prisma.category.findUnique({ where: { slug } });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await getCategory(slug);
  if (!category) return {};
  return {
    title: category.name,
    description: `Shop custom-ready ${category.name} apparel from MOCKERZ.`,
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<CatalogSearchParams>;
}) {
  const { category: slug } = await params;
  const [category, sp] = await Promise.all([getCategory(slug), searchParams]);

  if (!category) notFound();

  return (
    <Container className="flex flex-col gap-8 py-12 sm:py-16">
      <SectionHeading eyebrow="Catalog" title={category.name} />
      <CatalogResults categorySlug={category.slug} searchParams={sp} />
    </Container>
  );
}
