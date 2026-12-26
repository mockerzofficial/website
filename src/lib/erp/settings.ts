import { prisma } from "@/lib/prisma";

// Nilai awal dan statusnya disalin dari LKH tab "Standar", FR-ADM-04 (Norm),
// dan MN-ADM-03. Status ditampilkan di layar supaya angka asumsi tidak
// diperlakukan sebagai angka yang sudah sah.
export const SETTINGS = {
  menitEfektifShift: { label: "Menit efektif per orang per shift", value: 420, unit: "menit", status: "Asumsi, wajib time study" },
  pressPerSisi: { label: "Standar press per sisi", value: 1, unit: "menit/pcs", status: "Standar LKH" },
  sablonPerSisi: { label: "Standar sablon manual per sisi", value: 2.1, unit: "menit/pcs", status: "Turunan target 200 pcs/shift" },
  kapasitasDtfHarian: { label: "Kapasitas cetak DTF per hari", value: 170, unit: "meter", status: "FR-ADM-06, Peta MCS" },
  targetUtilisasi: { label: "Target utilisasi", value: 75, unit: "%", status: "18 Prioritas" },
  targetRejectDtf: { label: "Batas reject film DTF", value: 0.5, unit: "%", status: "GRD 2027" },
  targetDefect: { label: "Batas defect QC", value: 2, unit: "%", status: "GRD Produksi" },
  desainMenit: { label: "Batas ACC sampai file siap", value: 60, unit: "menit", status: "Standar LKH" },
  jamMacet: { label: "JO dianggap berhenti setelah", value: 24, unit: "jam", status: "Usulan SOP-ADM-01" },
  jamBatasDtf: { label: "Batas jam masuk order DTF hari itu", value: 19, unit: "jam", status: "FR-ADM-06, T06" },
  dpMinimum: { label: "DP minimal sebelum JO diserahkan", value: 50, unit: "%", status: "Peta proses 3A, langkah 3.4" },
  hargaDtfPerCm: { label: "Harga DTF Express per cm", value: 300, unit: "Rp", status: "Ditetapkan GM Des 2026" },
  upsize2XL: { label: "Upsize dewasa 2XL", value: 10000, unit: "Rp", status: "Template JO Rev. 1" },
  upsize3XL: { label: "Upsize dewasa 3XL", value: 15000, unit: "Rp", status: "Template JO Rev. 1" },
  upsize4XL: { label: "Upsize dewasa 4XL", value: 20000, unit: "Rp", status: "Template JO Rev. 1" },
  upsize5XL: { label: "Upsize dewasa 5XL", value: 25000, unit: "Rp", status: "Template JO Rev. 1" },
  upsizeAnak: { label: "Upsize anak 2XL ke atas", value: 5000, unit: "Rp", status: "Ditetapkan GM Des 2026" },
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type Settings = Record<SettingKey, number>;

export const DEFAULT_SETTINGS = Object.fromEntries(
  Object.entries(SETTINGS).map(([k, v]) => [k, v.value]),
) as Settings;

export async function getSettings(): Promise<Settings> {
  const rows = await prisma.erpSetting.findMany();
  const result = { ...DEFAULT_SETTINGS };
  for (const row of rows) if (row.key in result) result[row.key as SettingKey] = row.value;
  return result;
}
