"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { Palette, ShoppingBag, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { QuantitySelector } from "./quantity-selector";
import { formatIDR } from "@/lib/constants";
import { fetchPriceQuote } from "@/lib/pricing-client";
import { useCartStore } from "@/lib/cart-store";

export type ProductDetailData = {
  id: string;
  slug: string;
  name: string;
  sku: string;
  categorySlug: string;
  categoryName: string;
  description: string;
  material: string;
  basePrice: number;
  images: { url: string; alt: string }[];
  colors: { id: string; name: string; hex: string }[];
  sizes: { id: string; label: string }[];
  variants: { id: string; colorId: string; sizeId: string; available: number }[];
  mockups: { colorId: string; side: string; imageUrl: string }[];
};

export function ProductDetail({ product }: { product: ProductDetailData }) {
  const [colorId, setColorId] = useState(product.colors[0]?.id ?? "");
  const [sizeId, setSizeId] = useState(product.sizes[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [addedMessage, setAddedMessage] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [unitPrice, setUnitPrice] = useState(product.basePrice);
  const addItem = useCartStore((s) => s.addItem);

  const gallery = useMemo(() => {
    const colorMockups = product.mockups.filter((m) => m.colorId === colorId);
    const front = colorMockups.find((m) => m.side === "FRONT");
    const back = colorMockups.find((m) => m.side === "BACK");
    const shots = [front, back].filter(Boolean) as { imageUrl: string; side: string }[];
    const combined = [
      ...shots.map((s) => ({ url: s.imageUrl, alt: `${product.name} — ${s.side}` })),
      ...product.images,
    ];
    return combined.length > 0 ? combined : [{ url: "", alt: product.name }];
  }, [colorId, product.mockups, product.images, product.name]);

  const mainImage = activeImage ?? gallery[0]?.url ?? "";

  const variant = product.variants.find((v) => v.colorId === colorId && v.sizeId === sizeId);
  const inStock = (variant?.available ?? 0) > 0;
  const lowStock = inStock && (variant?.available ?? 0) <= 10;

  function refreshPrice(nextQuantity: number) {
    setPriceError(null);
    startTransition(async () => {
      const { data, error } = await fetchPriceQuote({
        productId: product.id,
        quantity: nextQuantity,
      });
      if (error) {
        setPriceError(error);
        return;
      }
      if (data) setUnitPrice(data.unitPrice);
    });
  }

  function handleQuantityChange(next: number) {
    setQuantity(next);
    refreshPrice(next);
  }

  async function handleAddToCart() {
    if (!variant) return;
    setAddedMessage(null);
    const { data, error } = await fetchPriceQuote({ productId: product.id, quantity });
    if (error || !data) {
      setPriceError(error ?? "Unable to calculate price.");
      return;
    }
    const color = product.colors.find((c) => c.id === colorId);
    const size = product.sizes.find((s) => s.id === sizeId);
    addItem({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      variantId: variant.id,
      colorName: color?.name ?? "",
      colorHex: color?.hex ?? "#000000",
      sizeLabel: size?.label ?? "",
      quantity,
      printingMethodId: null,
      printingMethodName: null,
      printingSides: [],
      designId: null,
      designPreviewUrl: null,
      designSidesJson: null,
      thumbnailUrl: mainImage,
      unitPrice: data.unitPrice,
      subtotal: data.subtotal,
    });
    setAddedMessage(`Added ${quantity} × ${product.name} to your cart.`);
  }

  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
      {/* Gallery */}
      <div className="flex flex-col gap-3">
        <div className="relative aspect-square overflow-hidden rounded-2xl border border-border bg-paper-raised">
          {mainImage ? (
            <Image src={mainImage} alt={product.name} fill className="object-cover" priority />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-ink-muted">
              No image available
            </div>
          )}
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {gallery.map((img, i) => (
            <button
              key={`${img.url}-${i}`}
              onClick={() => setActiveImage(img.url)}
              className={`relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border transition-colors ${
                mainImage === img.url ? "border-ink" : "border-border hover:border-border-strong"
              }`}
            >
              {img.url && <Image src={img.url} alt={img.alt} fill className="object-cover" />}
            </button>
          ))}
        </div>
      </div>

      {/* Details */}
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {product.categoryName} · SKU {product.sku}
          </span>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            {product.name}
          </h1>
          <p className="font-display text-2xl font-bold text-accent">
            {isPending ? (
              <span className="inline-flex items-center gap-2 text-lg text-ink-muted">
                <Loader2 size={16} className="animate-spin" /> Calculating...
              </span>
            ) : (
              formatIDR(unitPrice)
            )}
          </p>
          {priceError && <p className="text-sm text-danger">{priceError}</p>}
        </div>

        <p className="text-ink-soft">{product.description}</p>
        <p className="text-sm text-ink-muted">Material: {product.material}</p>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Color — {product.colors.find((c) => c.id === colorId)?.name}
          </span>
          <div className="flex flex-wrap gap-2">
            {product.colors.map((c) => (
              <button
                key={c.id}
                onClick={() => setColorId(c.id)}
                className={`h-9 w-9 rounded-full border-2 transition-transform ${
                  colorId === c.id ? "border-ink scale-110" : "border-transparent"
                }`}
                style={{ backgroundColor: c.hex, boxShadow: "0 0 0 1px rgba(19,19,19,0.12)" }}
                title={c.name}
                aria-label={c.name}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Size</span>
          <div className="flex flex-wrap gap-2">
            {product.sizes.map((s) => (
              <button
                key={s.id}
                onClick={() => setSizeId(s.id)}
                className={`h-10 min-w-10 rounded-lg border px-3 text-sm font-semibold transition-colors ${
                  sizeId === s.id
                    ? "border-ink bg-ink text-paper"
                    : "border-border text-ink-soft hover:border-border-strong"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Quantity
          </span>
          <QuantitySelector value={quantity} onChange={handleQuantityChange} />
        </div>

        <div>
          {inStock ? (
            <Badge tone={lowStock ? "warning" : "success"}>
              {lowStock ? `Only ${variant?.available} left` : "In stock"}
            </Badge>
          ) : (
            <Badge tone="danger">Out of stock</Badge>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <LinkButton href={`/design/${product.slug}`} variant="accent" size="lg" fullWidth>
            <Palette size={18} /> Design This Product
          </LinkButton>
          <Button
            variant="outline"
            size="lg"
            fullWidth
            disabled={!inStock || !variant}
            onClick={handleAddToCart}
          >
            <ShoppingBag size={18} /> Add to Cart
          </Button>
        </div>
        {addedMessage && (
          <p className="text-sm text-success">
            {addedMessage}{" "}
            <Link href="/cart" className="font-semibold underline underline-offset-4">
              View cart
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
