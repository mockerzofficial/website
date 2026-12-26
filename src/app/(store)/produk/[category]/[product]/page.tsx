import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { ProductDetail, type ProductDetailData } from "@/components/product/product-detail";
import { getProductDetail } from "@/lib/catalog";

type Params = { category: string; product: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { category, product: productSlug } = await params;
  const product = await getProductDetail(category, productSlug);
  if (!product) return {};
  return {
    title: product.name,
    description: product.description,
    openGraph: {
      title: product.name,
      description: product.description,
      images: product.images[0] ? [{ url: product.images[0].url }] : undefined,
    },
  };
}

export default async function ProductDetailPage({ params }: { params: Promise<Params> }) {
  const { category, product: productSlug } = await params;
  const product = await getProductDetail(category, productSlug);

  if (!product) notFound();

  const colorMap = new Map(product.variants.map((v) => [v.colorId, v.color]));
  const sizeMap = new Map(product.variants.map((v) => [v.sizeId, v.size]));

  const data: ProductDetailData = {
    id: product.id,
    slug: product.slug,
    name: product.name,
    sku: product.sku,
    categorySlug: product.category.slug,
    categoryName: product.category.name,
    description: product.description,
    material: product.material,
    basePrice: product.basePrice,
    images: product.images.map((i) => ({ url: i.url, alt: i.alt })),
    colors: Array.from(colorMap.values()).map((c) => ({ id: c.id, name: c.name, hex: c.hexCode })),
    sizes: Array.from(sizeMap.values())
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({ id: s.id, label: s.label })),
    variants: product.variants.map((v) => ({
      id: v.id,
      colorId: v.colorId,
      sizeId: v.sizeId,
      available: v.inventory?.available ?? 0,
    })),
    mockups: product.mockups.map((m) => ({
      colorId: m.colorId,
      side: m.side,
      imageUrl: m.imageUrl,
    })),
  };

  return (
    <Container className="py-12 sm:py-16">
      <ProductDetail product={data} />
    </Container>
  );
}
