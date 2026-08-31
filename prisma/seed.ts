// Initial seed data for local development & testing (spec §43).
// All product photography is generated placeholder art, clearly labeled as
// such — see src/lib/placeholder-art.ts. Nothing here is meant as real
// catalog content.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  galleryPlaceholderSvg,
  garmentMockupSvg,
  type GarmentCategory,
} from "../src/lib/placeholder-art";
import type { DesignSideKey } from "../src/lib/constants";

const prisma = new PrismaClient();

const PUBLIC_DIR = path.join(process.cwd(), "public", "placeholders");
const MOCKUP_DIR = path.join(PUBLIC_DIR, "mockups");
const GALLERY_DIR = path.join(PUBLIC_DIR, "gallery");

for (const dir of [MOCKUP_DIR, GALLERY_DIR]) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

function writeSvg(dir: string, filename: string, svg: string): string {
  writeFileSync(path.join(dir, filename), svg, "utf8");
  return `/placeholders/${path.basename(dir)}/${filename}`;
}

const COLORS = [
  { name: "Black", hex: "#1c1c1c" },
  { name: "White", hex: "#ffffff" },
  { name: "Navy", hex: "#1f2a44" },
  { name: "Grey", hex: "#8a8a8a" },
  { name: "Red", hex: "#b3261e" },
];

const SIZES = ["S", "M", "L", "XL", "XXL"];

const CATALOG_CATEGORIES = [
  { name: "T-Shirt", slug: "t-shirt" },
  { name: "Oversize", slug: "oversize" },
  { name: "Polo", slug: "polo" },
  { name: "Hoodie", slug: "hoodie" },
  { name: "Jacket", slug: "jacket" },
  { name: "Kids", slug: "kids" },
  { name: "Sport", slug: "sport" },
  { name: "Headwear", slug: "headwear" },
];

type SeedProduct = {
  name: string;
  slug: string;
  sku: string;
  categorySlug: string;
  category: GarmentCategory;
  description: string;
  material: string;
  weightGram: number;
  basePrice: number;
  hpp: number;
  sides: DesignSideKey[];
  printingCodes: string[];
};

const PRODUCTS: SeedProduct[] = [
  {
    name: "Combed 24s T-Shirt",
    slug: "combed-24s-t-shirt",
    sku: "MKZ-TS-C24",
    categorySlug: "t-shirt",
    category: "tshirt",
    description:
      "Everyday crewneck tee in soft 24s combed cotton. A reliable base layer for custom designs, from a single piece to full community orders.",
    material: "100% Combed Cotton 24s",
    weightGram: 160,
    basePrice: 75_000,
    hpp: 42_000,
    sides: ["FRONT", "BACK"],
    printingCodes: ["dtf", "screen-printing", "embroidery"],
  },
  {
    name: "Oversize T-Shirt",
    slug: "oversize-t-shirt",
    sku: "MKZ-TS-OVR",
    categorySlug: "oversize",
    category: "oversize",
    description:
      "Boxy, drop-shoulder streetwear fit in heavyweight cotton. Built for bold, large-format prints front and back.",
    material: "100% Cotton 30s Heavyweight",
    weightGram: 220,
    basePrice: 95_000,
    hpp: 55_000,
    sides: ["FRONT", "BACK"],
    printingCodes: ["dtf", "screen-printing", "sublimation"],
  },
  {
    name: "Polo Shirt",
    slug: "polo-shirt",
    sku: "MKZ-PL-STD",
    categorySlug: "polo",
    category: "polo",
    description:
      "Classic pique polo with ribbed collar and 3-button placket. A smart-casual staple for corporate and community orders.",
    material: "Pique Cotton Lacoste",
    weightGram: 200,
    basePrice: 110_000,
    hpp: 68_000,
    sides: ["FRONT", "BACK"],
    printingCodes: ["dtf", "embroidery"],
  },
  {
    name: "Hoodie",
    slug: "hoodie",
    sku: "MKZ-HD-STD",
    categorySlug: "hoodie",
    category: "hoodie",
    description:
      "Fleece pullover hoodie with kangaroo pocket and adjustable drawstring hood. Room for front, back and both sleeves.",
    material: "Fleece Cotton-Poly 320gsm",
    weightGram: 420,
    basePrice: 185_000,
    hpp: 110_000,
    sides: ["FRONT", "BACK", "LEFT_SLEEVE", "RIGHT_SLEEVE"],
    printingCodes: ["dtf", "screen-printing", "embroidery"],
  },
  {
    name: "Jacket",
    slug: "jacket",
    sku: "MKZ-JK-STD",
    categorySlug: "jacket",
    category: "jacket",
    description:
      "Zip-up fleece jacket with standing collar. A premium layer for corporate uniforms and community jackets.",
    material: "Polar Fleece 280gsm",
    weightGram: 450,
    basePrice: 225_000,
    hpp: 138_000,
    sides: ["FRONT", "BACK", "LEFT_SLEEVE", "RIGHT_SLEEVE"],
    printingCodes: ["dtf", "embroidery"],
  },
];

const PRINTING_METHODS = [
  {
    code: "dtf",
    name: "DTF",
    description: "Direct-to-film transfer. Full color, works on almost any fabric, no minimum quantity.",
    minQuantity: 1,
    maxWidthMm: 300,
    maxHeightMm: 400,
    prices: { FRONT: 15_000, BACK: 15_000, LEFT_SLEEVE: 8_000, RIGHT_SLEEVE: 8_000 } as Record<DesignSideKey, number>,
  },
  {
    code: "screen-printing",
    name: "Screen Printing",
    description: "Manual screen printing. Best unit economics at higher quantities, per-color setup cost applies offline.",
    minQuantity: 24,
    maxWidthMm: 350,
    maxHeightMm: 450,
    prices: { FRONT: 12_000, BACK: 12_000, LEFT_SLEEVE: 7_000, RIGHT_SLEEVE: 7_000 } as Record<DesignSideKey, number>,
  },
  {
    code: "embroidery",
    name: "Embroidery",
    description: "Stitched embroidery for logos and small text. Premium, durable finish.",
    minQuantity: 12,
    maxWidthMm: 100,
    maxHeightMm: 100,
    prices: { FRONT: 20_000, BACK: 20_000, LEFT_SLEEVE: 15_000, RIGHT_SLEEVE: 15_000 } as Record<DesignSideKey, number>,
  },
  {
    code: "sublimation",
    name: "Sublimation",
    description: "Dye-sublimation full-print, ideal for oversized all-over graphics on light-colored polyester blends.",
    minQuantity: 1,
    maxWidthMm: 300,
    maxHeightMm: 400,
    prices: { FRONT: 18_000, BACK: 18_000, LEFT_SLEEVE: 10_000, RIGHT_SLEEVE: 10_000 } as Record<DesignSideKey, number>,
  },
];

const QUANTITY_TIERS: { minQty: number; maxQty: number | null; discountValue: number }[] = [
  { minQty: 1, maxQty: 9, discountValue: 0 },
  { minQty: 10, maxQty: 24, discountValue: 5 },
  { minQty: 25, maxQty: 49, discountValue: 10 },
  { minQty: 50, maxQty: 99, discountValue: 15 },
  { minQty: 100, maxQty: null, discountValue: 20 },
];

const PRINTABLE_AREAS: Record<DesignSideKey, { x: number; y: number; width: number; height: number }> = {
  FRONT: { x: 180, y: 220, width: 240, height: 300 },
  BACK: { x: 175, y: 195, width: 250, height: 320 },
  LEFT_SLEEVE: { x: 70, y: 260, width: 85, height: 140 },
  RIGHT_SLEEVE: { x: 445, y: 260, width: 85, height: 140 },
};

async function main() {
  console.log("Seeding MOCKERZ database...");

  await prisma.$transaction([
    prisma.inventoryTransaction.deleteMany(),
    prisma.inventory.deleteMany(),
    prisma.cartItem.deleteMany(),
    prisma.cart.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.shipment.deleteMany(),
    prisma.order.deleteMany(),
    prisma.designObject.deleteMany(),
    prisma.designSide.deleteMany(),
    prisma.design.deleteMany(),
    prisma.customerTypePrice.deleteMany(),
    prisma.quantityTier.deleteMany(),
    prisma.pricingRule.deleteMany(),
    prisma.productPrintingMethod.deleteMany(),
    prisma.printingMethod.deleteMany(),
    prisma.printableArea.deleteMany(),
    prisma.mockup.deleteMany(),
    prisma.productImage.deleteMany(),
    prisma.productVariant.deleteMany(),
    prisma.product.deleteMany(),
    prisma.category.deleteMany(),
    prisma.color.deleteMany(),
    prisma.size.deleteMany(),
  ]);

  const colors = await Promise.all(
    COLORS.map((c) => prisma.color.create({ data: { name: c.name, hexCode: c.hex } }))
  );
  const colorByName = new Map(colors.map((c) => [c.name, c]));

  const sizes = await Promise.all(
    SIZES.map((label, i) => prisma.size.create({ data: { label, sortOrder: i } }))
  );

  const categories = await Promise.all(
    CATALOG_CATEGORIES.map((c) => prisma.category.create({ data: c }))
  );
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));

  const printingMethods = await Promise.all(
    PRINTING_METHODS.map((pm) =>
      prisma.printingMethod.create({
        data: {
          code: pm.code,
          name: pm.name,
          description: pm.description,
          minQuantity: pm.minQuantity,
          maxWidthMm: pm.maxWidthMm,
          maxHeightMm: pm.maxHeightMm,
          pricingRules: {
            create: Object.entries(pm.prices).map(([side, price]) => ({ side, price })),
          },
        },
      })
    )
  );
  const printingMethodByCode = new Map(printingMethods.map((pm) => [pm.code, pm]));

  for (const tier of QUANTITY_TIERS) {
    await prisma.quantityTier.create({
      data: {
        minQty: tier.minQty,
        maxQty: tier.maxQty,
        discountType: "PERCENTAGE",
        discountValue: tier.discountValue,
      },
    });
  }

  for (const p of PRODUCTS) {
    const category = categoryBySlug.get(p.categorySlug)!;

    const product = await prisma.product.create({
      data: {
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        categoryId: category.id,
        description: p.description,
        material: p.material,
        weightGram: p.weightGram,
        basePrice: p.basePrice,
        hpp: p.hpp,
        isFeatured: true,
        printingMethods: {
          create: p.printingCodes.map((code) => ({
            printingMethodId: printingMethodByCode.get(code)!.id,
          })),
        },
        customerPrices: {
          create: [
            { customerType: "RESELLER", price: Math.round((p.basePrice * 0.88) / 500) * 500 },
            { customerType: "CORPORATE", price: Math.round((p.basePrice * 0.85) / 500) * 500 },
            { customerType: "COMMUNITY", price: Math.round((p.basePrice * 0.92) / 500) * 500 },
          ],
        },
      },
    });

    // printable areas
    for (const side of p.sides) {
      const area = PRINTABLE_AREAS[side];
      await prisma.printableArea.create({
        data: { productId: product.id, side, ...area },
      });
    }

    // mockups + gallery, per color
    for (const color of colors) {
      for (const side of p.sides) {
        const svg = garmentMockupSvg({
          category: p.category,
          hex: color.hexCode,
          colorName: color.name,
          productName: p.name,
          side,
        });
        const filename = `${p.slug}-${color.name.toLowerCase()}-${side.toLowerCase()}.svg`;
        const url = writeSvg(MOCKUP_DIR, filename, svg);
        await prisma.mockup.create({
          data: { productId: product.id, colorId: color.id, side, imageUrl: url },
        });
      }
    }

    // gallery images (front/back/detail) sourced from the Black colorway
    const galleryShots = ["Front View", "Back View", "Detail"];
    for (let i = 0; i < galleryShots.length; i++) {
      const svg = galleryPlaceholderSvg({
        productName: p.name,
        label: galleryShots[i],
        hex: colorByName.get("Black")!.hexCode,
      });
      const url = writeSvg(GALLERY_DIR, `${p.slug}-${i}.svg`, svg);
      await prisma.productImage.create({
        data: { productId: product.id, url, alt: `${p.name} — ${galleryShots[i]}`, sortOrder: i },
      });
    }

    // variants + inventory across all colors x sizes
    for (const color of colors) {
      for (const size of sizes) {
        const variant = await prisma.productVariant.create({
          data: {
            productId: product.id,
            colorId: color.id,
            sizeId: size.id,
            sku: `${p.sku}-${color.name.slice(0, 3).toUpperCase()}-${size.label}`,
          },
        });
        const available = 20 + Math.floor(Math.random() * 130);
        await prisma.inventory.create({
          data: {
            variantId: variant.id,
            available,
            sold: Math.floor(Math.random() * 20),
          },
        });
      }
    }

    console.log(`  seeded ${p.name} (${p.sides.length} sides, ${colors.length * sizes.length} variants)`);
  }

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
