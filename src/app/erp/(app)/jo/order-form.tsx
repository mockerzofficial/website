import { ActionForm } from "@/components/erp/action-form";
import { Check, Grid, Section, SelectField, TextField } from "@/components/erp/ui";
import { Input, Select } from "@/components/ui/input";
import {
  BRANCH_NAMES,
  DELIVERIES,
  DOCUMENT_TYPES,
  MAX_ITEMS,
  METHODS,
  ORDER_TYPES,
  PAYMENT_METHODS,
  PRIORITIES,
  PRODUCTS,
  SHIRT_SOURCES,
  SIZE_CATEGORIES,
  SIZES,
  SLEEVES,
} from "@/lib/erp/options";
import { type Job } from "@/lib/erp/service/job";
import { toLocalInput, today } from "@/lib/erp/time";
import { type ActionState } from "../../actions";

/** Satu form untuk JO baru dan perbaikan data. Cabang tidak bisa diubah. */
export function OrderForm({ job, branch, action }: { job?: Job; branch?: string | null; action: (form: FormData) => Promise<ActionState> }) {
  return (
    <ActionForm action={action} submit={job ? "Simpan perubahan" : "Buat JO"} className="gap-4">
      <Section title="Order">
        <Grid className="lg:grid-cols-4">
          <SelectField label="Dokumen Accurate" name="documentType" options={DOCUMENT_TYPES} defaultValue={job?.documentType} hint="Pilih Faktur hanya bila tidak ada SO" />
          <TextField label="Nomor dokumen" name="number" defaultValue={job?.number} autoComplete="off" hint="Salin utuh dari Accurate, menjadi nomor JO" required />
          {!job && <SelectField label="Cabang" name="branch" options={branch ? [branch] : BRANCH_NAMES} />}
          <TextField label="Tanggal order" name="orderDate" type="date" defaultValue={job?.orderDate ?? today()} required />
          <TextField label="Deadline (WITA)" name="deadline" type="datetime-local" defaultValue={job && toLocalInput(job.deadline)} required />
          <SelectField label="Jenis order" name="orderType" options={ORDER_TYPES} defaultValue={job?.orderType} />
          <SelectField label="Cara pengerjaan" name="method" options={Object.entries(METHODS).map(([value, label]) => ({ value, label }))} defaultValue={job?.method} hint="Menentukan tahap yang dilewati JO" />
          <SelectField label="Prioritas" name="priority" options={PRIORITIES} defaultValue={job?.priority} />
          <SelectField label="Sumber kaos" name="shirtSource" options={SHIRT_SOURCES} defaultValue={job?.shirtSource} />
          <SelectField label="Produk" name="product" options={PRODUCTS} defaultValue={job?.product} />
          <TextField label="Bahan" name="material" defaultValue={job?.material ?? ""} />
        </Grid>
      </Section>

      <Section title="Pelanggan dan penyerahan">
        <Grid className="lg:grid-cols-4">
          <TextField label="Nama pelanggan" name="customerName" defaultValue={job?.customerName} required />
          <TextField label="Nomor WA" name="phone" type="tel" defaultValue={job?.phone ?? ""} />
          <SelectField label="Penyerahan" name="delivery" options={DELIVERIES} defaultValue={job?.delivery} />
          <SelectField label="Metode bayar" name="paymentMethod" options={PAYMENT_METHODS} placeholder="Pilih" defaultValue={job?.paymentMethod ?? ""} />
          <TextField label="Alamat kirim" name="address" defaultValue={job?.address ?? ""} hint="Wajib bila dikirim" className="sm:col-span-2" />
          <TextField label="Catatan" name="notes" defaultValue={job?.notes ?? ""} className="sm:col-span-2" />
        </Grid>
      </Section>

      <Section title="Rincian kaos">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-sm [&_td]:py-1 [&_td]:pr-2 [&_th]:pr-2 [&_th]:pb-1 [&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:text-ink-soft">
            <thead>
              <tr>
                <th>Warna</th>
                <th>Lengan</th>
                <th>Kategori</th>
                {SIZES.map((s) => (
                  <th key={s.field}>{s.label}</th>
                ))}
                <th>Harga per pcs (Rp)</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: MAX_ITEMS }, (_, i) => {
                const item = job?.items[i];
                const props = (name: string) => ({ name: `item.${i}.${name}`, "aria-label": `Baris ${i + 1} ${name}` });
                return (
                  <tr key={i}>
                    <td>
                      <Input {...props("color")} defaultValue={item?.color} className="h-9 w-32 px-2" />
                    </td>
                    <td>
                      <Select {...props("sleeve")} defaultValue={item?.sleeve} className="h-9 w-28 px-2">
                        {SLEEVES.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </Select>
                    </td>
                    <td>
                      <Select {...props("sizeCategory")} defaultValue={item?.sizeCategory} className="h-9 w-24 px-2">
                        {SIZE_CATEGORIES.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </Select>
                    </td>
                    {SIZES.map((s) => (
                      <td key={s.field}>
                        <Input {...props(s.field)} type="number" min={0} defaultValue={item?.[s.field] || ""} className="h-9 w-12 px-2" />
                      </td>
                    ))}
                    <td>
                      <Input {...props("basePrice")} type="number" min={0} defaultValue={item?.basePrice || ""} className="h-9 w-28 px-2" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-soft">Upsize 2XL ke atas ditambahkan sistem sesuai Standar.</p>
      </Section>

      <Section title="Desain dan cetak">
        <Grid className="lg:grid-cols-4">
          <TextField label="Posisi dan ukuran cetak" name="printPosition" defaultValue={job?.printPosition ?? ""} hint="Contoh: dada kiri 10x10 cm, punggung A3" className="sm:col-span-2" />
          <TextField label="Jumlah sisi cetak" name="printSides" type="number" min={1} max={6} defaultValue={job?.printSides ?? 1} required />
          <TextField label="File desain" name="designFile" defaultValue={job?.designFile ?? ""} hint="Nama file atau link" />
          <TextField label="Bukti persetujuan" name="approvalEvidence" defaultValue={job?.approvalEvidence ?? ""} hint="Link atau tanggal chat ACC" className="sm:col-span-2" />
          <TextField label="Meter DTF" name="dtfMeters" type="number" step="0.01" min={0} defaultValue={job?.dtfMeters || ""} />
          <TextField label="Harga DTF per meter (Rp)" name="dtfPricePerMeter" type="number" min={0} defaultValue={job?.dtfPricePerMeter || ""} />
          <TextField label="Biaya tambahan (Rp)" name="extraCost" type="number" min={0} defaultValue={job?.extraCost || ""} />
          <TextField label="Diskon (Rp)" name="discount" type="number" min={0} defaultValue={job?.discount || ""} />
        </Grid>
        <div className="mt-4">
          <Check name="mockupApproved" defaultChecked={job?.mockupApproved}>
            Mockup sudah disetujui pelanggan
          </Check>
        </div>
      </Section>
    </ActionForm>
  );
}
