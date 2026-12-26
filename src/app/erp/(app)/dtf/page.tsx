import type { Metadata } from "next";
import { ActionForm } from "@/components/erp/action-form";
import { AutoRefresh } from "@/components/erp/refresh";
import { Card } from "@/components/ui/card";
import { Check, Empty, Facts, Grid, More, num, PageHead, rupiah, Section, SelectField, Table, Tag, TextField } from "@/components/erp/ui";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/erp/auth";
import { BRANCH_NAMES, DELIVERIES, DTF_PRIORITIES, PAYMENT_METHODS } from "@/lib/erp/options";
import { can } from "@/lib/erp/roles";
import { expressScope, printBlock } from "@/lib/erp/service/express";
import { formatDateTime, startOfDay, today } from "@/lib/erp/time";
import {
  approveExpressCreditAction,
  createExpressAction,
  deliverExpressAction,
  endExpressAction,
  holdExpressAction,
  payExpressAction,
  readyExpressAction,
  startExpressAction,
} from "../../actions";
import { DeliveryFields, PaymentFields, PrintEndFields, PrintStartFields } from "../fields";

export const metadata: Metadata = { title: "DTF Express" };

const STATUS: Record<string, string> = { ANTRIAN: "Antrian", CETAK: "Dicetak", SELESAI: "Siap diserahkan", HOLD: "Ditahan", DISERAHKAN: "Diserahkan" };

export default async function ExpressPage() {
  const user = await requirePage("dtf.lihat");
  const [orders, delivered, machines] = await Promise.all([
    prisma.dtfOrder.findMany({
      where: {
        ...expressScope(user),
        status: { not: "DISERAHKAN" },
        ...(user.role === "KURIR" ? { delivery: "Dikirim" } : {}),
      },
      include: { payments: true, prints: { include: { operator: true, machine: true } } },
      orderBy: { deadline: "asc" },
    }),
    prisma.dtfOrder.findMany({
      where: { ...expressScope(user), delivered: { at: { gte: startOfDay(today()) } } },
      include: { delivered: true },
    }),
    prisma.machine.findMany({ orderBy: { name: "asc" } }),
  ]);
  const rank = (p: string) => (p === "Urgent" ? 0 : p.startsWith("Express") ? 1 : 2);
  orders.sort((a, b) => rank(a.priority) - rank(b.priority) || a.deadline.getTime() - b.deadline.getTime());

  const create = can(user.role, "dtf.buat");
  const pay = can(user.role, "bayar.catat");
  const print = can(user.role, "dtf.cetak");
  const money = can(user.role, "jo.nilai");
  const contact = can(user.role, "jo.kontak");
  const now = new Date();

  return (
    <>
      {!create && <AutoRefresh />}
      <PageHead title="DTF Express" note="Order cetak film tanpa JO. Kuncinya nomor nota Accurate, urutannya Urgent dulu lalu deadline." />
      <div className="flex flex-col gap-4">
        {create && (
          <Section title="Order baru">
            <ActionForm action={createExpressAction} submit="Catat order" clear>
              <Grid className="lg:grid-cols-4">
                <TextField label="Nomor nota Accurate" name="noteNumber" required />
                <SelectField label="Cabang" name="branch" options={user.branch ? [user.branch] : BRANCH_NAMES} />
                <TextField label="Nama pelanggan" name="customerName" required />
                <TextField label="Nomor WA" name="phone" type="tel" />
                <TextField label="Panjang (cm)" name="lengthCm" type="number" step="any" min={1} required />
                <SelectField label="Prioritas" name="priority" options={DTF_PRIORITIES} />
                <TextField label="Deadline (WITA)" name="deadline" type="datetime-local" required />
                <SelectField label="Metode bayar" name="paymentMethod" options={PAYMENT_METHODS} />
                <SelectField label="Penyerahan" name="delivery" options={DELIVERIES} />
                <TextField label="Alamat" name="address" hint="Wajib bila dikirim" />
                <TextField label="Catatan" name="notes" className="sm:col-span-2" />
              </Grid>
              <Check name="designApproved">File sudah ACC pelanggan</Check>
            </ActionForm>
          </Section>
        )}
        {orders.length === 0 && (
          <Section title="Tidak ada order terbuka">
            <Empty>Order baru dicatat oleh Sales.</Empty>
          </Section>
        )}
        <ul className="grid gap-4 lg:grid-cols-2">
          {orders.map((o) => {
            const outstanding = o.total - o.payments.reduce((s, p) => s + p.amount, 0);
            const block = printBlock(o);
            const running = o.prints.find((p) => !p.endedAt);
            const ok = o.prints.reduce((s, p) => s + p.meterOk, 0);
            const canDeliver = can(user.role, "dtf.serah") && (o.delivery === "Dikirim") === (user.role === "KURIR");
            const late = o.deadline < now && o.status !== "SELESAI";
            return (
              <li key={o.id}>
                <Card className="flex h-full flex-col gap-4 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display font-semibold">{o.noteNumber}</h2>
                    <Tag tone={o.status === "HOLD" ? "danger" : o.status === "SELESAI" ? "success" : "neutral"}>
                      {o.status === "ANTRIAN" && !o.readyToPrint ? "Belum siap cetak" : STATUS[o.status]}
                    </Tag>
                    {o.priority !== "Normal" && <Tag tone={o.priority === "Urgent" ? "danger" : "warning"}>{o.priority}</Tag>}
                  </div>
                  <Facts
                    rows={[
                      ["Pelanggan", `${o.customerName}, ${o.branch}`],
                      ["Panjang", `${num(o.lengthCm)} cm${ok > 0 ? `, tercetak ${num(ok, 2)} m` : ""}`],
                      ["Deadline", <span key="d" className={late ? "font-medium text-danger" : undefined}>{formatDateTime(o.deadline)}</span>],
                      ...(contact ? ([["Kontak", [o.phone, o.delivery === "Dikirim" && o.address].filter(Boolean).join(", ")]] as [string, string][]) : []),
                      ...(money ? ([["Nilai", rupiah(o.total)]] as [string, string][]) : []),
                      ...(money || canDeliver
                        ? ([["Sisa tagihan", `${rupiah(outstanding)} (${o.paymentMethod}${o.paymentMethod === "Tempo" ? (o.creditApprovedBy ? ", disetujui" : ", belum disetujui") : ""})`]] as [string, string][])
                        : []),
                      ...(o.notes ? ([["Catatan", o.notes]] as [string, string][]) : []),
                      ...(running ? ([["Sedang cetak", `${running.operator.name} di ${running.machine.name}`]] as [string, string][]) : []),
                    ]}
                  />
                  {can(user.role, "tempo.setujui") && o.paymentMethod === "Tempo" && !o.creditApprovedBy && (
                    <ActionForm action={approveExpressCreditAction.bind(null, o.id)} submit="Setujui tempo" confirm={`Setujui tempo ${rupiah(o.total)}?`} />
                  )}
                  {pay && outstanding > 0 && (
                    <More title="Catat pembayaran">
                      <ActionForm action={payExpressAction.bind(null, o.id)} submit="Simpan pembayaran" clear>
                        <PaymentFields max={outstanding} />
                      </ActionForm>
                    </More>
                  )}
                  {create && !o.readyToPrint && (o.status === "ANTRIAN" || o.status === "HOLD") && (
                    <ActionForm action={readyExpressAction.bind(null, o.id)} submit="Siap cetak">
                      {!o.designApproved && <Check name="designApproved">File sudah ACC pelanggan</Check>}
                      {block && o.designApproved && <p className="text-sm text-warning">{block}</p>}
                    </ActionForm>
                  )}
                  {print && o.status === "ANTRIAN" && o.readyToPrint && (
                    <>
                      <ActionForm action={startExpressAction.bind(null, o.id)} submit="Mulai cetak">
                        <PrintStartFields machines={machines} />
                      </ActionForm>
                      <More title="File bermasalah">
                        <ActionForm action={holdExpressAction.bind(null, o.id)} submit="Tahan order" variant="outline">
                          <TextField label="Alasan" name="reason" required />
                        </ActionForm>
                      </More>
                    </>
                  )}
                  {print && running && (
                    <ActionForm action={endExpressAction.bind(null, running.id)} submit="Simpan hasil cetak">
                      <PrintEndFields />
                      <Check name="finished">Seluruh order selesai dicetak</Check>
                    </ActionForm>
                  )}
                  {canDeliver && o.status === "SELESAI" && (
                    <ActionForm action={deliverExpressAction.bind(null, o.id)} submit="Serahkan">
                      <DeliveryFields delivery={o.delivery} cod={o.paymentMethod === "COD" ? outstanding : 0} />
                    </ActionForm>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
        {delivered.length > 0 && (
          <Section title="Diserahkan hari ini">
            <Table head={["Nota", "Pelanggan", "Diterima", "Jam", "Ketepatan"]}>
              {delivered.map((o) => (
                <tr key={o.id}>
                  <td>{o.noteNumber}</td>
                  <td>{o.customerName}</td>
                  <td>{o.delivered!.receivedBy}</td>
                  <td className="whitespace-nowrap">{formatDateTime(o.delivered!.at)}</td>
                  <td>{o.delivered!.onTime ? "Tepat waktu" : "Terlambat"}</td>
                </tr>
              ))}
            </Table>
          </Section>
        )}
      </div>
    </>
  );
}
