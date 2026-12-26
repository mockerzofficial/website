// Pilihan dropdown. Sumber: LKH, tab "Opsi dropdown" dan "Standar".

export const BRANCH_NAMES = ["Antang", "Gowa", "Bone", "Palopo"];
/** Dokumen Accurate yang nomornya menjadi nomor JO. */
export const DOCUMENT_TYPES = ["SO", "Faktur"];

export const ORDER_TYPES = ["Sablon kaos", "Corporate", "Kaos polos", "Konveksi", "DTF"];
export const METHODS = {
  DTF: "Kaos dengan DTF",
  SABLON: "Sablon manual",
  POLOS: "Kaos polos (tanpa sablon)",
  VENDOR: "Dikerjakan vendor",
} as const;
export type Method = keyof typeof METHODS;

export const PRIORITIES = ["Normal", "Urgent", "Order besar"];
export const DTF_PRIORITIES = ["Normal", "Express (hari ini)", "Urgent"];
export const CUSTOMER_SHIRT = "Dari pelanggan";
export const SHIRT_SOURCES = [
  "Stok toko",
  CUSTOMER_SHIRT,
  "Dari vendor TG",
  "Dari vendor SK",
  "Dari vendor LK",
  "Dari vendor lainnya",
  "MIX (Toko+Vendor)",
];
export const PRODUCTS = [
  "Kaos combed 30s",
  "Kaos combed 24s",
  "Kaos polo PE",
  "Kaos polo Lacoste",
  "Kaos lengan panjang",
  "Hoodie",
  "Jersey",
  "Kaos pelanggan",
  "Tote bag",
  "Lainnya",
];
export const SLEEVES = ["Pendek", "Panjang", "Tanpa lengan"];
export const SIZE_CATEGORIES = ["Dewasa", "Anak"];
export const PAYMENT_METHODS = ["Tunai", "Transfer", "QRIS", "COD", "Tempo"];
export const CASH_METHODS = ["Tunai", "Transfer", "QRIS"];
export const DELIVERIES = ["Diambil", "Dikirim"];
export const CHANNELS = {
  Diambil: ["Pick up (ambil sendiri)", "Ojol"],
  Dikirim: ["Internal Kurir", "Ekspedisi"],
} as const;

export const DESIGN_LABELS = ["Mockup", "Depan", "Belakang", "Lengan kiri", "Lengan kanan", "File cetak", "Lainnya"];

export const SHIFTS = ["Shift 1", "Shift 2"];
export const PRINT_REJECT_CAUSES = [
  "Layout / salah file",
  "Mesin / head",
  "Tinta / powder",
  "Setting operator",
  "Film cacat",
];
export const MAIN_PROCESS = { DTF: "Press DTF", SABLON: "Sablon manual" } as const;
export const PRESS_REJECT_CAUSES = [
  "Suhu / tekanan / waktu",
  "Posisi miring",
  "DTF tidak menempel",
  "Tinta sablon",
  "Kaos cacat",
];
export const DEFECT_TYPES = [
  "Desain beda mockup",
  "Warna pudar / beda",
  "Mengelupas / retak",
  "Posisi miring",
  "Size / warna salah",
  "Kaos cacat / kotor",
  "Qty kurang",
];
export const DEFECT_SOURCES = [
  "Sales / CS",
  "Desain",
  "Cetak DTF",
  "Press",
  "Sablon",
  "Gudang / bahan",
  "Supplier",
];
export const DEFECT_CATEGORIES = {
  K1: "K1 - kotor, bisa dibersihkan",
  K2: "K2 - bisa diperbaiki",
  K3: "K3 - tidak layak jual",
} as const;

export const STOCK_CATEGORIES = [
  "Kaos polos",
  "Film DTF",
  "Tinta DTF",
  "Powder DTF",
  "Tinta sablon",
  "Packing",
  "Merchandise",
  "Lainnya",
];
export const UNITS = ["pcs", "meter", "roll", "kg", "liter", "lusin", "pack", "set"];

export const SIZES = [
  { field: "s", label: "S" },
  { field: "m", label: "M" },
  { field: "l", label: "L" },
  { field: "xl", label: "XL" },
  { field: "xxl", label: "2XL" },
  { field: "xxxl", label: "3XL" },
  { field: "xxxxl", label: "4XL" },
  { field: "xxxxxl", label: "5XL" },
] as const;
export type SizeField = (typeof SIZES)[number]["field"];
export const MAX_ITEMS = 4; // batas baris di Cetak JO
