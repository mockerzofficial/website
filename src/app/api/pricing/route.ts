import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calculatePrice, PricingError, type PricingQuantityTier } from "@/lib/pricing";
import { pricingRequestSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = pricingRequestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid pricing request.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { productId, quantity, customerType, printingMethodId, printingSides } = parsed.data;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: { customerPrices: true },
  });

  if (!product || product.status !== "ACTIVE") {
    return NextResponse.json({ error: "Product not found or unavailable." }, { status: 404 });
  }

  let printingMethod = null;
  if (printingMethodId) {
    const method = await prisma.printingMethod.findUnique({
      where: { id: printingMethodId },
      include: { pricingRules: true, products: { select: { productId: true } } },
    });
    if (!method || !method.active) {
      return NextResponse.json({ error: "Printing method not found or inactive." }, { status: 404 });
    }
    printingMethod = {
      id: method.id,
      name: method.name,
      minQuantity: method.minQuantity,
      pricingRules: method.pricingRules,
      allowedProductIds: method.products.map((p) => p.productId),
    };
  }

  const quantityTiers: PricingQuantityTier[] = (
    await prisma.quantityTier.findMany({
      where: {
        OR: [{ printingMethodId: null }, { printingMethodId: printingMethodId ?? undefined }],
      },
    })
  ).map((t) => ({
    printingMethodId: t.printingMethodId,
    minQty: t.minQty,
    maxQty: t.maxQty,
    discountType: t.discountType as PricingQuantityTier["discountType"],
    discountValue: t.discountValue,
  }));

  try {
    const result = calculatePrice(
      { productId, quantity, customerType, printingMethod, printingSides },
      product,
      quantityTiers
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof PricingError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    console.error("Pricing calculation failed", err);
    return NextResponse.json({ error: "Unable to calculate price." }, { status: 500 });
  }
}
