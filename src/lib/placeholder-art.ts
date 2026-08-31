// Generates clearly-labeled placeholder garment SVGs for seed data.
// These stand in for real product photography / mockups, which admins
// replace per product+color+side from /admin/products without any code
// change (see Mockup model).

import type { DesignSideKey } from "./constants";

type GarmentCategory = "tshirt" | "oversize" | "polo" | "hoodie" | "jacket";

function readableTextColor(hex: string): string {
  const c = hex.replace("#", "");
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? "#1a1a1a" : "#f5f5f5";
}

function garmentPath(category: GarmentCategory): string {
  // Shared crew-neck silhouette, tuned slightly per category. Coordinates
  // sit in a 600x700 canvas so PrintableArea (x,y,w,h) admins configure
  // maps 1:1 onto this space.
  switch (category) {
    case "hoodie":
      return "M220,150 C220,110 260,80 300,80 C340,80 380,110 380,150 L380,150 C430,140 470,170 490,220 L540,300 L490,330 L460,270 L460,620 C460,650 435,670 405,670 L195,670 C165,670 140,650 140,620 L140,270 L110,330 L60,300 L110,220 C130,170 170,140 220,150 Z";
    case "jacket":
      return "M225,150 C225,112 262,85 300,85 C338,85 375,112 375,150 C420,145 465,175 485,225 L535,300 L485,332 L455,272 L455,630 C455,652 437,670 415,670 L305,670 L305,180 L295,180 L295,670 L185,670 C163,670 145,652 145,630 L145,272 L115,332 L65,300 L115,225 C135,175 180,145 225,150 Z";
    case "polo":
      return "M235,145 L300,190 L365,145 C405,150 440,175 460,215 L500,280 L460,315 L430,265 L430,630 C430,652 412,670 390,670 L210,670 C188,670 170,652 170,630 L170,265 L140,315 L100,280 L140,215 C160,175 195,150 235,145 Z";
    case "oversize":
      return "M195,160 C195,118 240,85 300,85 C360,85 405,118 405,160 C450,152 492,180 512,228 L555,310 L502,340 L472,278 L472,640 C472,662 454,680 432,680 L168,680 C146,680 128,662 128,640 L128,278 L98,340 L45,310 L88,228 C108,180 150,152 195,160 Z";
    case "tshirt":
    default:
      return "M215,150 L300,200 L385,150 C425,155 460,182 478,222 L515,295 L470,325 L442,270 L442,625 C442,648 424,666 402,666 L198,666 C176,666 158,648 158,625 L158,270 L130,325 L85,295 L122,222 C140,182 175,155 215,150 Z";
  }
}

export function garmentMockupSvg(opts: {
  category: GarmentCategory;
  hex: string;
  colorName: string;
  productName: string;
  side: DesignSideKey;
}): string {
  const { category, hex, colorName, productName, side } = opts;
  const textColor = readableTextColor(hex);
  const strokeColor = hex.toLowerCase() === "#ffffff" ? "#d4d4d4" : "rgba(0,0,0,0.18)";
  const path = garmentPath(category);
  const sideLabel = side.replace("_", " ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 700" width="600" height="700">
  <rect width="600" height="700" fill="#f4f3f0"/>
  <path d="${path}" fill="${hex}" stroke="${strokeColor}" stroke-width="3"/>
  <g font-family="Arial, sans-serif" text-anchor="middle">
    <text x="300" y="690" font-size="15" fill="#9a9a93" letter-spacing="2">MOCKERZ PLACEHOLDER MOCKUP</text>
  </g>
  <g font-family="Arial, sans-serif" text-anchor="middle" fill="${textColor}">
    <text x="300" y="400" font-size="20" font-weight="700" opacity="0.85">${escapeXml(productName)}</text>
    <text x="300" y="428" font-size="15" opacity="0.7">${escapeXml(colorName)} · ${escapeXml(sideLabel)}</text>
  </g>
</svg>`;
}

export function galleryPlaceholderSvg(opts: {
  productName: string;
  label: string;
  hex: string;
}): string {
  const { productName, label, hex } = opts;
  const textColor = readableTextColor(hex);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <rect width="800" height="800" fill="${hex}"/>
  <rect x="0" y="0" width="800" height="800" fill="black" opacity="0.03"/>
  <g font-family="Arial, sans-serif" text-anchor="middle" fill="${textColor}">
    <text x="400" y="380" font-size="28" font-weight="700">${escapeXml(productName)}</text>
    <text x="400" y="415" font-size="17" opacity="0.75">${escapeXml(label)}</text>
  </g>
  <text x="400" y="770" font-family="Arial, sans-serif" text-anchor="middle" font-size="14" fill="${textColor}" opacity="0.55" letter-spacing="2">PLACEHOLDER IMAGE</text>
</svg>`;
}

export function templateThumbSvg(opts: { name: string; category: string; hex: string }): string {
  const { name, category, hex } = opts;
  const textColor = readableTextColor(hex);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="500" height="500">
  <rect width="500" height="500" fill="${hex}"/>
  <g font-family="Arial, sans-serif" text-anchor="middle" fill="${textColor}">
    <text x="250" y="240" font-size="26" font-weight="800">${escapeXml(name)}</text>
    <text x="250" y="270" font-size="14" opacity="0.7" letter-spacing="2">${escapeXml(category.toUpperCase())} TEMPLATE</text>
  </g>
</svg>`;
}

function escapeXml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type { GarmentCategory };
