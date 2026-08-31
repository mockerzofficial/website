import type { PrintableAreaRect } from "../design-types";

export type ObjectBoundsCheck = { objectId: string; label: string; outOfBounds: boolean };

// Fabric's ACoords-style bounding box, expressed as plain numbers so this
// module has no fabric.js import and stays trivially testable.
export type SimpleBounds = { left: number; top: number; width: number; height: number };

export function isFullyInside(bounds: SimpleBounds, area: PrintableAreaRect): boolean {
  return (
    bounds.left >= area.x - 0.5 &&
    bounds.top >= area.y - 0.5 &&
    bounds.left + bounds.width <= area.x + area.width + 0.5 &&
    bounds.top + bounds.height <= area.y + area.height + 0.5
  );
}

export function isCompletelyOutside(bounds: SimpleBounds, area: PrintableAreaRect): boolean {
  return (
    bounds.left + bounds.width <= area.x ||
    bounds.left >= area.x + area.width ||
    bounds.top + bounds.height <= area.y ||
    bounds.top >= area.y + area.height
  );
}

// Heuristic upscale detector: without physical print DPI in the schema we
// treat "rendered larger than N% of native pixel size" as likely-blurry.
export function isLikelyBlurry(nativeWidth: number, renderedWidth: number, threshold = 1.4): boolean {
  if (nativeWidth <= 0) return false;
  return renderedWidth / nativeWidth > threshold;
}
