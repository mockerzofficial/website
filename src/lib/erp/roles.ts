// Satu-satunya sumber hak akses ERP. Dasar: SOP-ADM-01 (Penanggung jawab,
// Siapa mengisi apa), MN-ADM-03 (Titik kontrol), SOP-PUR-03.
// Halaman /erp/akses menampilkan tabel ini apa adanya.

export const ROLES = {
  DIREKTUR: "Direktur",
  SUPERVISOR: "Supervisor Operasional",
  LEADER: "Leader",
  ASISTEN_LEADER: "Asisten Leader",
  SALES: "Sales",
  DESIGNER: "Designer",
  GUDANG: "Gudang",
  OPERATOR_DTF: "Operator DTF",
  OPERATOR_PRESS: "Operator Press & Sablon",
  KURIR: "Kurir",
  PURCHASING: "Purchasing",
  ACCOUNTING: "Accounting",
  FINANCE: "Finance",
  HC: "Human Capital",
} as const;

export type Role = keyof typeof ROLES;
export const ROLE_KEYS = Object.keys(ROLES) as Role[];
export const isRole = (v: string): v is Role => Object.hasOwn(ROLES, v);

const NON_HC = ROLE_KEYS.filter((r) => r !== "HC");
const LEADERS: Role[] = ["LEADER", "ASISTEN_LEADER"];
const OFFICE: Role[] = ["DIREKTUR", "SUPERVISOR", ...LEADERS, "SALES", "ACCOUNTING", "FINANCE"];

export const PERMISSIONS = {
  "jo.lihat": { label: "Melihat JO dan posisinya", roles: NON_HC },
  "jo.nilai": { label: "Melihat harga dan nilai order", roles: OFFICE },
  "jo.kontak": { label: "Melihat nomor WA dan alamat pelanggan", roles: [...OFFICE, "KURIR"] },
  "jo.buat": { label: "Membuat JO dan mengisi data order", roles: ["SALES"] },
  "jo.kendali": { label: "Menarik revisi, membatalkan, menunjuk pengganti, memutus reject", roles: LEADERS },
  "bayar.catat": { label: "Mencatat DP dan pelunasan", roles: ["SALES"] },
  "tempo.setujui": { label: "Menyetujui pembayaran tempo", roles: ["FINANCE", "DIREKTUR"] },
  "dtf.lihat": { label: "Melihat order DTF Express", roles: [...OFFICE, "DESIGNER", "OPERATOR_DTF", "KURIR"] },
  "dtf.buat": { label: "Mencatat order DTF Express dan menandai siap cetak", roles: ["SALES"] },
  "dtf.cetak": { label: "Mencetak order DTF Express", roles: ["OPERATOR_DTF"] },
  "dtf.serah": { label: "Menyerahkan order DTF Express", roles: ["SALES", "KURIR"] },
  "rencana.lihat": {
    label: "Melihat rencana produksi",
    roles: ["DIREKTUR", "SUPERVISOR", ...LEADERS, "SALES", "DESIGNER", "GUDANG", "OPERATOR_DTF", "OPERATOR_PRESS"],
  },
  "rencana.atur": { label: "Menjadwalkan dan mengunci rencana harian", roles: LEADERS },
  "stok.lihat": {
    label: "Melihat stok",
    roles: ["DIREKTUR", "SUPERVISOR", ...LEADERS, "SALES", "GUDANG", "PURCHASING", "ACCOUNTING"],
  },
  "stok.master": { label: "Mendaftarkan barang dan titik pesan ulang", roles: ["PURCHASING"] },
  "stok.catat": { label: "Mencatat barang masuk, keluar, dan hitungan", roles: ["GUDANG", "ASISTEN_LEADER"] },
  "stok.setujui": { label: "Menyetujui penyesuaian stok", roles: ["DIREKTUR"] },
  "mesin.atur": { label: "Mengubah status mesin DTF", roles: ["SUPERVISOR", ...LEADERS] },
  "standar.atur": { label: "Mengubah standar dan target", roles: ["DIREKTUR"] },
  "kontrol.lihat": {
    label: "Melihat titik kontrol dan log tindakan",
    roles: ["DIREKTUR", "SUPERVISOR", ...LEADERS, "ACCOUNTING", "FINANCE"],
  },
  "kontrol.isi": { label: "Mengisi angka harian SOC", roles: LEADERS },
  "kontrol.periksa": { label: "Memeriksa isian harian", roles: ["FINANCE"] },
  "tindakan.tulis": { label: "Menulis akar masalah dan tindakan", roles: ["SUPERVISOR", ...LEADERS] },
  "tindakan.verifikasi": { label: "Memverifikasi tindakan", roles: ["DIREKTUR", "SUPERVISOR"] },
  "pengguna.atur": { label: "Mengelola akun karyawan", roles: ["HC", "DIREKTUR"] },
  "audit.lihat": { label: "Melihat jejak audit", roles: ["DIREKTUR", "SUPERVISOR"] },
} satisfies Record<string, { label: string; roles: readonly Role[] }>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission].roles as readonly Role[]).includes(role);
}
