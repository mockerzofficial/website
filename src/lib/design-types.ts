import type { DesignSideKey } from "./constants";

export type PrintableAreaRect = { x: number; y: number; width: number; height: number };

export const CANVAS_WIDTH = 600;
export const CANVAS_HEIGHT = 700;

export type DesignerColor = { id: string; name: string; hex: string };
export type DesignerSize = { id: string; label: string };

export type DesignerVariant = {
  id: string;
  colorId: string;
  sizeId: string;
  available: number;
};

export type DesignerMockup = { colorId: string; side: DesignSideKey; imageUrl: string };

export type DesignerPrintingMethod = {
  id: string;
  name: string;
  description: string;
  minQuantity: number;
  prices: Partial<Record<DesignSideKey, number>>;
};

export type DesignerProduct = {
  id: string;
  slug: string;
  name: string;
  basePrice: number;
  sides: DesignSideKey[];
  colors: DesignerColor[];
  sizes: DesignerSize[];
  variants: DesignerVariant[];
  mockups: DesignerMockup[];
  printableAreas: Partial<Record<DesignSideKey, PrintableAreaRect>>;
  printingMethods: DesignerPrintingMethod[];
};

export type ToolId = "select" | "text" | "image" | "shapes" | "layers";

export type SideSnapshot = {
  canvasJson: Record<string, unknown> | null; // fabric canvas.toJSON() output, null = empty
  hasContent: boolean;
};

export type DesignWarning = { level: "warning" | "error"; message: string };
