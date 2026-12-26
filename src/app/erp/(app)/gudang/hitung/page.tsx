import type { Metadata } from "next";
import { ActionForm } from "@/components/erp/action-form";
import { Grid, PageHead, Section, SelectField, TextField } from "@/components/erp/ui";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/erp/auth";
import { countStockAction } from "../../../actions";

export const metadata: Metadata = { title: "Hitung stok" };

/** Halaman sendiri supaya angka sistem tidak terlihat saat menghitung (SOP-PUR-03). */
export default async function CountPage() {
  await requirePage("stok.catat");
  const items = await prisma.stockItem.findMany({
    where: { active: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: { id: true, code: true, name: true, unit: true },
  });
  return (
    <>
      <PageHead title="Hitung stok" note="Hitung barangnya dulu, baru isi. Angka sistem sengaja tidak ditampilkan. Selisih muncul di halaman Gudang dan diputus Direktur." />
      <Section title="Hasil hitungan">
        <ActionForm action={countStockAction} submit="Simpan hitungan" clear>
          <Grid>
            <SelectField label="Barang" name="itemId" options={items.map((i) => ({ value: i.id, label: `${i.code} ${i.name} (${i.unit})` }))} placeholder="Pilih barang" required />
            <TextField label="Jumlah fisik" name="physicalQty" type="number" step="any" min={0} required />
          </Grid>
        </ActionForm>
      </Section>
    </>
  );
}
