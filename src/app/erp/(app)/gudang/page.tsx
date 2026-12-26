import type { Metadata } from "next";
import { ActionForm } from "@/components/erp/action-form";
import { Button, LinkButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, Grid, num, PageHead, Section, SelectField, Table, Tag, TextField } from "@/components/erp/ui";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/erp/auth";
import { SIZE_CATEGORIES, SIZES, SLEEVES, STOCK_CATEGORIES, UNITS } from "@/lib/erp/options";
import { can } from "@/lib/erp/roles";
import { staffNames } from "@/lib/erp/service/queries";
import { formatDateTime, today } from "@/lib/erp/time";
import {
  approveCountAction,
  createItemAction,
  explainCountAction,
  issueStockAction,
  receiveStockAction,
  refuseCountAction,
  reorderPointAction,
} from "../../actions";

export const metadata: Metadata = { title: "Gudang" };
const TYPES: Record<string, string> = { MASUK: "Masuk", KELUAR: "Keluar", RETUR: "Kembali", TITIPAN: "Titipan", PENYESUAIAN: "Penyesuaian" };

export default async function WarehousePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requirePage("stok.lihat");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().toLowerCase() : "";
  const [items, counts, moves, names] = await Promise.all([
    prisma.stockItem.findMany({ where: { active: true }, orderBy: [{ category: "asc" }, { name: "asc" }, { code: "asc" }] }),
    prisma.stockCount.findMany({ where: { status: "MENUNGGU" }, include: { item: true }, orderBy: { countedAt: "asc" } }),
    prisma.stockTransaction.findMany({ orderBy: { createdAt: "desc" }, take: 30, include: { item: true } }),
    staffNames(),
  ]);
  const shown = items.filter((i) => !query || `${i.code} ${i.name} ${i.category}`.toLowerCase().includes(query));
  const low = items.filter((i) => i.reorderPoint > 0 && i.quantity <= i.reorderPoint);
  const record = can(user.role, "stok.catat");
  const master = can(user.role, "stok.master");
  const decide = can(user.role, "stok.setujui");
  const options = items.map((i) => ({ value: i.id, label: `${i.code} ${i.name} (${i.unit})` }));

  const moveFields = (documentLabel: string) => (
    <Grid>
      <SelectField label="Barang" name="itemId" options={options} placeholder="Pilih barang" required className="sm:col-span-2" />
      <TextField label="Jumlah" name="quantity" type="number" step="any" min={0} required />
      <TextField label={documentLabel} name="document" required />
      <TextField label="Tanggal transaksi" name="occurredOn" type="date" max={today()} defaultValue={today()} required />
      <TextField label="Catatan" name="notes" />
    </Grid>
  );

  return (
    <>
      <PageHead title="Gudang" note="Barang keluar hanya dengan nomor dokumen. Tidak ada barang bergerak tanpa catatan.">
        {record && (
          <LinkButton href="/erp/gudang/hitung" size="sm" variant="outline">
            Hitung stok
          </LinkButton>
        )}
      </PageHead>
      <div className="flex flex-col gap-4">
        {low.length > 0 && (
          <Section title={`Perlu dipesan (${low.length})`}>
            <ul className="flex flex-col gap-1 text-sm">
              {low.map((i) => (
                <li key={i.id}>
                  {i.code} {i.name}: sisa {num(i.quantity)} {i.unit}, titik pesan {num(i.reorderPoint)}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {counts.length > 0 && (
          <Section title="Selisih hitungan">
            <ul className="flex flex-col divide-y divide-border">
              {counts.map((c) => (
                <li key={c.id} className="flex flex-col gap-3 py-3 text-sm">
                  <p>
                    <b className="font-medium">
                      {c.item.code} {c.item.name}
                    </b>
                    : sistem {num(c.systemQty)}, fisik {num(c.physicalQty)}, selisih <b className="text-danger">{num(c.physicalQty - c.systemQty)}</b> {c.item.unit}. Dihitung {names.get(c.countedById)}, {formatDateTime(c.countedAt)}.
                    <span className="block text-ink-soft">Penyebab: {c.cause ?? "belum ditelusuri"}</span>
                  </p>
                  {record && (
                    <ActionForm action={explainCountAction.bind(null, c.id)} submit="Simpan penyebab" variant="outline">
                      <TextField label="Penyebab selisih" name="cause" defaultValue={c.cause ?? ""} required />
                    </ActionForm>
                  )}
                  {decide && (
                    <div className="flex flex-wrap gap-3">
                      <ActionForm action={approveCountAction.bind(null, c.id)} submit="Setujui penyesuaian" confirm={`Sesuaikan stok ${c.item.name}?`} />
                      <ActionForm action={refuseCountAction.bind(null, c.id)} submit="Tolak, hitung ulang" variant="outline" />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {record && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Barang masuk">
              <ActionForm action={receiveStockAction} submit="Catat masuk" clear>
                {moveFields("Nomor PO atau surat jalan")}
              </ActionForm>
            </Section>
            <Section title="Barang keluar di luar JO">
              <ActionForm action={issueStockAction} submit="Catat keluar" clear>
                {moveFields("Nomor SO atau faktur")}
              </ActionForm>
            </Section>
          </div>
        )}
        {master && (
          <Section title="Daftarkan barang">
            <ActionForm action={createItemAction} submit="Daftarkan" clear>
              <Grid className="lg:grid-cols-5">
                <TextField label="Kode" name="code" hint="Sama dengan Accurate" required />
                <SelectField label="Kategori" name="category" options={STOCK_CATEGORIES} />
                <TextField label="Nama" name="name" required />
                <SelectField label="Satuan" name="unit" options={UNITS} />
                <TextField label="Titik pesan ulang" name="reorderPoint" type="number" step="any" min={0} />
                <TextField label="Warna" name="color" hint="Wajib untuk kaos" />
                <SelectField label="Lengan" name="sleeve" options={SLEEVES} placeholder="Bukan kaos" />
                <SelectField label="Kategori ukuran" name="sizeCategory" options={SIZE_CATEGORIES} placeholder="Bukan kaos" />
                <SelectField label="Size" name="size" options={SIZES.map((s) => s.label)} placeholder="Bukan kaos" />
              </Grid>
            </ActionForm>
          </Section>
        )}
        <Section
          title={`Stok (${shown.length})`}
          aside={
            <form className="flex gap-2">
              <Input name="q" defaultValue={query} placeholder="Kode atau nama" aria-label="Cari barang" className="h-9 w-44" />
              <Button size="sm" variant="outline" type="submit">
                Cari
              </Button>
            </form>
          }
        >
          {shown.length === 0 ? (
            <Empty>{items.length === 0 ? "Belum ada barang. Purchasing mendaftarkan barang, lalu Gudang mencatat stok awal." : "Tidak ada barang yang cocok."}</Empty>
          ) : (
            <Table head={["Kode", "Barang", "Kategori", "Sisa", "Titik pesan"]}>
              {shown.map((i) => (
                <tr key={i.id}>
                  <td className="whitespace-nowrap">{i.code}</td>
                  <td>{i.name}</td>
                  <td>{i.category}</td>
                  <td className="whitespace-nowrap">
                    {num(i.quantity)} {i.unit}{" "}
                    {i.reorderPoint > 0 && i.quantity <= i.reorderPoint && <Tag tone="warning">Pesan</Tag>}
                  </td>
                  <td>
                    {master ? (
                      <ActionForm action={reorderPointAction.bind(null, i.id)} submit="Simpan" variant="outline" className="flex-row flex-wrap items-center gap-2">
                        <input name="reorderPoint" type="number" step="any" min={0} defaultValue={i.reorderPoint} aria-label={`Titik pesan ${i.code}`} className="h-9 w-20 rounded-lg border border-border bg-paper px-2" />
                      </ActionForm>
                    ) : (
                      num(i.reorderPoint)
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Section>
        <Section title="30 transaksi terakhir">
          {moves.length === 0 ? (
            <Empty>Belum ada transaksi.</Empty>
          ) : (
            <Table head={["Dicatat", "Jenis", "Barang", "Jumlah", "Dokumen", "Oleh", "Catatan"]}>
              {moves.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap">{formatDateTime(m.createdAt)}</td>
                  <td>{TYPES[m.type]}</td>
                  <td>{m.item ? `${m.item.code} ${m.item.name}` : "Kaos titipan pelanggan"}</td>
                  <td>{num(m.quantity)}</td>
                  <td>{m.document}</td>
                  <td>{names.get(m.staffId)}</td>
                  <td>{m.notes}</td>
                </tr>
              ))}
            </Table>
          )}
        </Section>
      </div>
    </>
  );
}
