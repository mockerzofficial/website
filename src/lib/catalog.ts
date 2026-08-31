import { prisma } from "./prisma";
import type { Prisma } from "@prisma/client";

export type ProductCardData = {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
  categorySlug: string;
  startingPrice: number;
  colors: { name: string; hex: string }[];
  sizes: string[];
  thumbnailUrl: string;
  inStock: boolean;
  isFeatured: boolean;
};

function toCardData(
  product: Prisma.ProductGetPayload<{
    include: {
      category: true;
      images: true;
      variants: { include: { color: true; size: true; inventory: true } };
    };
  }>
): ProductCardData {
  const colorMap = new Map<string, { name: string; hex: string }>();
  const sizeSet = new Set<string>();
  let totalAvailable = 0;

  for (const variant of product.variants) {
    colorMap.set(variant.color.id, { name: variant.color.name, hex: variant.color.hexCode });
    sizeSet.add(variant.size.label);
    totalAvailable += variant.inventory?.available ?? 0;
  }

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    categoryName: product.category.name,
    categorySlug: product.category.slug,
    startingPrice: product.basePrice,
    colors: Array.from(colorMap.values()),
    sizes: Array.from(sizeSet),
    thumbnailUrl: product.images[0]?.url ?? "",
    inStock: totalAvailable > 0,
    isFeatured: product.isFeatured,
  };
}

const cardInclude = {
  category: true,
  images: { orderBy: { sortOrder: "asc" as const }, take: 1 },
  variants: { include: { color: true, size: true, inventory: true } },
};

export async function getFeaturedProducts(limit = 4): Promise<ProductCardData[]> {
  const products = await prisma.product.findMany({
    where: { status: "ACTIVE", isFeatured: true },
    include: cardInclude,
    take: limit,
    orderBy: { createdAt: "desc" },
  });
  return products.map(toCardData);
}

export async function getCategories() {
  return prisma.category.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true } } },
  });
}

export type CatalogFilters = {
  q?: string;
  category?: string;
  colors?: string[];
  sizes?: string[];
  minPrice?: number;
  maxPrice?: number;
  sort?: "recommended" | "newest" | "price-asc" | "price-desc" | "best-seller";
};

export async function getCatalogProducts(filters: CatalogFilters): Promise<ProductCardData[]> {
  const where: Prisma.ProductWhereInput = { status: "ACTIVE" };

  if (filters.category) {
    where.category = { slug: filters.category };
  }
  if (filters.q) {
    where.OR = [
      { name: { contains: filters.q } },
      { sku: { contains: filters.q } },
      { category: { name: { contains: filters.q } } },
    ];
  }
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    where.basePrice = {
      ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
      ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
    };
  }
  const variantConditions: Prisma.ProductVariantListRelationFilter[] = [];
  if (filters.colors?.length) {
    variantConditions.push({ some: { color: { name: { in: filters.colors } } } });
  }
  if (filters.sizes?.length) {
    variantConditions.push({ some: { size: { label: { in: filters.sizes } } } });
  }
  if (variantConditions.length === 1) {
    where.variants = variantConditions[0];
  } else if (variantConditions.length > 1) {
    where.AND = variantConditions.map((cond) => ({ variants: cond }));
  }

  const orderBy: Prisma.ProductOrderByWithRelationInput =
    filters.sort === "newest"
      ? { createdAt: "desc" }
      : filters.sort === "price-asc"
        ? { basePrice: "asc" }
        : filters.sort === "price-desc"
          ? { basePrice: "desc" }
          : { isFeatured: "desc" };

  const products = await prisma.product.findMany({ where, include: cardInclude, orderBy });

  if (filters.sort === "best-seller") {
    products.sort((a, b) => {
      const soldA = a.variants.reduce((s, v) => s + (v.inventory?.sold ?? 0), 0);
      const soldB = b.variants.reduce((s, v) => s + (v.inventory?.sold ?? 0), 0);
      return soldB - soldA;
    });
  }

  return products.map(toCardData);
}

export async function getAllColors() {
  return prisma.color.findMany({ orderBy: { name: "asc" } });
}

export async function getAllSizes() {
  return prisma.size.findMany({ orderBy: { sortOrder: "asc" } });
}

export async function getProductDetail(categorySlug: string, productSlug: string) {
  const product = await prisma.product.findFirst({
    where: { slug: productSlug, category: { slug: categorySlug }, status: "ACTIVE" },
    include: {
      category: true,
      images: { orderBy: { sortOrder: "asc" } },
      variants: { include: { color: true, size: true, inventory: true } },
      mockups: { include: { color: true } },
      printableAreas: true,
      printingMethods: { include: { printingMethod: { include: { pricingRules: true } } } },
      customerPrices: true,
    },
  });
  return product;
}

export async function getProductForDesigner(productSlug: string) {
  const product = await prisma.product.findFirst({
    where: { slug: productSlug, status: "ACTIVE" },
    include: {
      category: true,
      variants: { include: { color: true, size: true, inventory: true } },
      mockups: { include: { color: true } },
      printableAreas: true,
      printingMethods: { include: { printingMethod: { include: { pricingRules: true } } } },
    },
  });
  return product;
}
