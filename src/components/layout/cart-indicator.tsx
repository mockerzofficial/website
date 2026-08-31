"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { useCartStore, cartItemCount } from "@/lib/cart-store";

export function CartIndicator() {
  const items = useCartStore((s) => s.items);
  const count = cartItemCount(items);

  return (
    <Link
      href="/cart"
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-paper-raised text-ink transition-colors hover:border-border-strong"
      aria-label="Cart"
    >
      <ShoppingBag size={18} strokeWidth={1.75} />
      {count > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
          {count}
        </span>
      )}
    </Link>
  );
}
