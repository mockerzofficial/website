"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { DesignSideKey } from "./constants";

export type CartItem = {
  id: string; // client-generated line id
  productId: string;
  productName: string;
  productSlug: string;
  variantId: string;
  colorName: string;
  colorHex: string;
  sizeLabel: string;
  quantity: number;
  printingMethodId: string | null;
  printingMethodName: string | null;
  printingSides: DesignSideKey[];
  designId: string | null;
  designPreviewUrl: string | null;
  designSidesJson: Partial<Record<DesignSideKey, string>> | null;
  thumbnailUrl: string;
  unitPrice: number;
  subtotal: number;
};

type CartState = {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "id">) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number, unitPrice?: number) => void;
  clear: () => void;
};

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (item) =>
        set((state) => ({
          items: [
            ...state.items,
            { ...item, id: `${item.variantId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` },
          ],
        })),
      removeItem: (id) => set((state) => ({ items: state.items.filter((i) => i.id !== id) })),
      updateQuantity: (id, quantity, unitPrice) =>
        set((state) => ({
          items: state.items.map((i) => {
            if (i.id !== id) return i;
            const price = unitPrice ?? i.unitPrice;
            return { ...i, quantity, unitPrice: price, subtotal: price * quantity };
          }),
        })),
      clear: () => set({ items: [] }),
    }),
    { name: "mockerz-cart" }
  )
);

export function cartItemCount(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.quantity, 0);
}
