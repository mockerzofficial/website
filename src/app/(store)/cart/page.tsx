"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Trash2, MessageCircle, ShoppingBag } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton, Button } from "@/components/ui/button";
import { QuantitySelector } from "@/components/product/quantity-selector";
import { useCartStore, cartItemCount, type CartItem } from "@/lib/cart-store";
import { fetchPriceQuote } from "@/lib/pricing-client";
import { formatIDR, SIDE_LABELS, WHATSAPP_HELP_URL } from "@/lib/constants";
import { useHydrated } from "@/lib/use-hydrated";

export default function CartPage() {
  const items = useCartStore((s) => s.items);
  const removeItem = useCartStore((s) => s.removeItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const hydrated = useHydrated();
  const [busyId, setBusyId] = useState<string | null>(null);

  const total = items.reduce((sum, i) => sum + i.subtotal, 0);

  async function handleQuantityChange(item: CartItem, quantity: number) {
    setBusyId(item.id);
    const { data } = await fetchPriceQuote({
      productId: item.productId,
      quantity,
      printingMethodId: item.printingMethodId,
      printingSides: item.printingSides,
    });
    updateQuantity(item.id, quantity, data?.unitPrice);
    setBusyId(null);
  }

  return (
    <Container className="flex flex-col gap-8 py-12 sm:py-16">
      <SectionHeading eyebrow="Cart" title="Your Cart" />

      {!hydrated ? null : items.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          description="Browse the catalog or start a custom design to add your first item."
          action={
            <div className="flex gap-3">
              <LinkButton href="/produk" variant="outline">
                Shop Products
              </LinkButton>
              <LinkButton href="/design" variant="accent">
                Start Designing
              </LinkButton>
            </div>
          }
        />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          <div className="flex flex-col gap-4">
            {items.map((item) => (
              <div key={item.id} className="flex gap-4 rounded-2xl border border-border bg-paper-raised p-4">
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-paper">
                  {item.thumbnailUrl && (
                    <Image src={item.thumbnailUrl} alt={item.productName} fill className="object-cover" />
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/produk/${item.productSlug}`}
                        className="font-display text-base font-semibold text-ink"
                      >
                        {item.productName}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-ink/10"
                            style={{ backgroundColor: item.colorHex }}
                          />
                          {item.colorName}
                        </span>
                        {" · "}
                        Size {item.sizeLabel}
                        {item.printingMethodName && <> · {item.printingMethodName}</>}
                      </p>
                      {item.printingSides.length > 0 && (
                        <p className="text-xs text-ink-muted">
                          Printed on: {item.printingSides.map((s) => SIDE_LABELS[s]).join(", ")}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-ink-muted transition-colors hover:text-danger"
                      aria-label="Remove item"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
                    <QuantitySelector
                      value={item.quantity}
                      onChange={(q) => handleQuantityChange(item, q)}
                    />
                    <div className="text-right">
                      <p className="text-xs text-ink-muted">
                        {busyId === item.id ? "Updating..." : `${formatIDR(item.unitPrice)} / pc`}
                      </p>
                      <p className="font-display text-base font-bold text-ink">
                        {formatIDR(item.subtotal)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex h-fit flex-col gap-5 rounded-2xl border border-border bg-paper-raised p-6">
            <h2 className="font-display text-lg font-semibold text-ink">Order Summary</h2>
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink-muted">Items ({cartItemCount(items)})</span>
              <span className="text-ink">{formatIDR(total)}</span>
            </div>
            <div className="flex items-center justify-between text-sm text-ink-muted">
              <span>Shipping</span>
              <span>Calculated at checkout</span>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-4 font-display text-lg font-bold text-ink">
              <span>Total</span>
              <span>{formatIDR(total)}</span>
            </div>

            <Button variant="primary" size="lg" fullWidth disabled>
              <ShoppingBag size={18} /> Proceed to Checkout
            </Button>
            <p className="text-center text-xs text-ink-muted">
              Online checkout is coming in the next release. To place this order now, send it to
              us on WhatsApp and we&apos;ll confirm payment and production with you directly.
            </p>
            <a
              href={WHATSAPP_HELP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-ink px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-ink/5"
            >
              <MessageCircle size={16} /> Order via WhatsApp
            </a>
          </div>
        </div>
      )}
    </Container>
  );
}
