import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { Designer } from "@/components/designer/designer";
import { getProductForDesigner } from "@/lib/catalog";
import type { DesignSideKey } from "@/lib/constants";
import type { DesignerProduct } from "@/lib/design-types";

type Params = { product: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { product: slug } = await params;
  const product = await getProductForDesigner(slug);
  if (!product) return {};
  return { title: `Design your ${product.name}` };
}

export default async function DesignerPage({ params }: { params: Promise<Params> }) {
  const { product: slug } = await params;
  const product = await getProductForDesigner(slug);

  if (!product) notFound();

  const colorMap = new Map(product.variants.map((v) => [v.colorId, v.color]));
  const sizeMap = new Map(product.variants.map((v) => [v.sizeId, v.size]));

  const data: DesignerProduct = {
    id: product.id,
    slug: product.slug,
    name: product.name,
    basePrice: product.basePrice,
    sides: Array.from(new Set(product.printableAreas.map((a) => a.side))) as DesignSideKey[],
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
      side: m.side as DesignSideKey,
      imageUrl: m.imageUrl,
    })),
    printableAreas: Object.fromEntries(
      product.printableAreas.map((a) => [a.side, { x: a.x, y: a.y, width: a.width, height: a.height }])
    ),
    printingMethods: product.printingMethods.map((ppm) => ({
      id: ppm.printingMethod.id,
      name: ppm.printingMethod.name,
      description: ppm.printingMethod.description,
      minQuantity: ppm.printingMethod.minQuantity,
      prices: Object.fromEntries(
        ppm.printingMethod.pricingRules.map((r) => [r.side, r.price])
      ),
    })),
  };

  return (
    <Container>
      <Designer product={data} />
    </Container>
  );
}
