import { type Machine } from "@prisma/client";
import { type ReactNode } from "react";
import { LinkButton } from "@/components/ui/button";
import { ActionForm } from "@/components/erp/action-form";
import { Check, Empty, Grid, More, num, Section, SelectField, Table, TextField } from "@/components/erp/ui";
import { prisma } from "@/lib/prisma";
import { type User } from "@/lib/erp/auth";
import { DEFECT_CATEGORIES, DEFECT_SOURCES, DEFECT_TYPES, type Method, PRESS_REJECT_CAUSES, SHIFTS } from "@/lib/erp/options";
import { can, type Role, ROLES } from "@/lib/erp/roles";
import { type Job } from "@/lib/erp/service/job";
import { formatDateTime, toLocalInput, today } from "@/lib/erp/time";
import { deliveryBlock, production } from "@/lib/erp/totals";
import { needsOf, type StepKey, stepRoles, STEPS } from "@/lib/erp/workflow";
import {
  acceptShiftAction,
  acceptStepAction,
  closeJobAction,
  decideDefectAction,
  deliverJobAction,
  depositShirtsAction,
  endJobPrintAction,
  endPressAction,
  finishDesignAction,
  finishPressAction,
  finishPrintAction,
  finishQcAction,
  finishVendorAction,
  finishWarehouseAction,
  issueShirtsAction,
  offerShiftAction,
  recordQcAction,
  rejectStepAction,
  returnShirtsAction,
  startJobPrintAction,
  startPressAction,
  submitJobAction,
  substituteAction,
  voidRecordAction,
} from "../../../actions";
import { DeliveryFields, PrintEndFields, PrintStartFields } from "../../fields";

type StaffRow = { id: string; name: string; role: string };
type Props = {
  stepKey: StepKey;
  job: Job;
  user: User;
  staff: StaffRow[];
  machines: Machine[];
  missing: string[];
  outstanding: number;
};

/** Yang diperiksa penerima sebelum paraf (SOP-ADM-01, titik serah terima). */
const CHECKS: Record<StepKey, string> = {
  ORDER: "",
  TERIMA: "Saya sudah memeriksa data, jumlah per size, mockup, dan bukti bayar",
  DESAIN: "Saya sudah memeriksa mockup, posisi, dan ukuran cetak di JO",
  GUDANG: "Saya sudah memeriksa warna, size, dan jumlah kaos di JO",
  DTF: "Saya sudah membuka file dan ukurannya sesuai JO",
  PRESS: "Saya sudah menghitung kaos dan film, jumlahnya sesuai JO",
  VENDOR: "Kaos dan file siap diserahkan ke vendor",
  QC: "Saya sudah menghitung barang jadi dan tidak ikut mengerjakan JO ini",
  SERAH: "Saya sudah menghitung barang dan label sesuai JO",
  TUTUP: "Saya sudah mencocokkan JO, pembayaran, dan bukti serah terima",
};

export async function StepPanel(props: Props) {
  const { stepKey: key, job, user, staff } = props;
  const step = job.steps.find((s) => s.key === key)!;
  const roles = stepRoles(key, job.delivery);
  const mine = step.status === "DIKERJAKAN" && step.ownerId === user.id;
  const pressedByMe = key === "QC" && job.presses.some((p) => p.operatorId === user.id);
  const candidates = staff
    .filter((s) => s.id !== step.ownerId && roles.includes(s.role as Role) && !(key === "QC" && job.presses.some((p) => p.operatorId === s.id)))
    .map((s) => ({ value: s.id, label: s.name }));
  const givers = needsOf(job.method as Method, key);

  if (step.status === "MENUNGGU") {
    return (
      <Section title={`${STEPS[key]}: menunggu paraf`}>
        {!roles.includes(user.role) ? (
          <Empty>Diterima oleh {roles.map((r) => ROLES[r]).join(" atau ")}, menunggu sejak {formatDateTime(step.since)}.</Empty>
        ) : pressedByMe ? (
          <Empty>Anda mengerjakan press JO ini. QC harus dilakukan operator lain.</Empty>
        ) : (
          <div className="flex flex-col gap-4">
            <ActionForm action={acceptStepAction.bind(null, job.id, key)} submit="Paraf, saya terima">
              <Check name="checked" required>
                {CHECKS[key]}
              </Check>
              {key === "TERIMA" && <TextField label="Tanggal produksi" name="plannedDate" type="date" min={today()} defaultValue={today()} required className="sm:w-60" />}
            </ActionForm>
            <More title="Ada yang salah, kembalikan">
              <ActionForm action={rejectStepAction.bind(null, job.id, key)} submit="Kembalikan" variant="outline">
                <Grid>
                  <SelectField label="Harus diperbaiki oleh" name="cause" options={givers.map((g) => ({ value: g, label: STEPS[g] }))} />
                  <TextField label="Alasan" name="reason" required />
                </Grid>
              </ActionForm>
            </More>
          </div>
        )}
      </Section>
    );
  }

  const incoming = step.pendingOwnerId === user.id;
  const work = mine || (key === "GUDANG" && step.status === "SELESAI");
  return (
    <Section title={step.status === "SELESAI" ? `${STEPS[key]}: kaos pengganti` : `${STEPS[key]}: ${mine ? "Anda pegang" : `dipegang ${step.owner?.name}`}`}>
      <div className="flex flex-col gap-4">
        {incoming && <ActionForm action={acceptShiftAction.bind(null, job.id, key)} submit="Paraf, saya terima shift ini" />}
        {work ? <Work {...props} /> : <Empty>Hanya pemegang tahap ini yang bisa mengisi.</Empty>}
        {key === "QC" && <Decisions {...props} />}
        {mine && !["ORDER", "TERIMA"].includes(key) && (
          <More title="Serahkan ke shift berikutnya">
            {candidates.length ? (
              <ActionForm action={offerShiftAction.bind(null, job.id, key)} submit="Serahkan shift" variant="outline">
                <Grid>
                  <SelectField label="Penerima" name="staffId" options={candidates} />
                  <TextField label="Sisa pekerjaan dan kendala" name="note" required />
                </Grid>
              </ActionForm>
            ) : (
              <Empty>Tidak ada orang lain dengan peran yang sama.</Empty>
            )}
          </More>
        )}
        {step.status === "DIKERJAKAN" && !mine && can(user.role, "jo.kendali") && (
          <More title="Tunjuk pengganti">
            {candidates.length ? (
              <ActionForm action={substituteAction.bind(null, job.id, key)} submit="Tunjuk pengganti" variant="outline">
                <Grid>
                  <SelectField label="Pengganti" name="staffId" options={candidates} />
                  <TextField label="Alasan" name="reason" required />
                </Grid>
              </ActionForm>
            ) : (
              <Empty>Tidak ada orang lain dengan peran yang sama.</Empty>
            )}
          </More>
        )}
      </div>
    </Section>
  );
}

function Finish({ blocked, children }: { blocked?: string | null; children: ReactNode }) {
  return blocked ? <p className="text-sm text-warning">{blocked}</p> : <>{children}</>;
}

const VoidButton = ({ id, kind, recordId }: { id: string; kind: "DTF" | "PRESS" | "QC"; recordId: string }) => (
  <ActionForm action={voidRecordAction.bind(null, id, kind, recordId)} submit="Batalkan" variant="outline" confirm="Batalkan catatan ini? Pembatalan masuk riwayat." />
);

async function Work({ stepKey, job, user, machines, missing, outstanding }: Props) {
  const id = job.id;
  const state = production(job);
  switch (stepKey) {
    case "ORDER":
      return (
        <>
          {missing.length > 0 && (
            <div className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
              Belum lengkap: {missing.join(", ")}.
            </div>
          )}
          <div>
            <LinkButton href={`/erp/jo/${id}/edit`} size="sm" variant="outline">
              Ubah data
            </LinkButton>
          </div>
          {missing.length === 0 && <ActionForm action={submitJobAction.bind(null, id)} submit="Serahkan ke Leader" />}
        </>
      );
    case "DESAIN":
      if (job.files.length === 0) return <p className="text-sm text-warning">Unggah desain yang sudah disetujui dulu di bagian Desain.</p>;
      return (
        <ActionForm action={finishDesignAction.bind(null, id)} submit="File siap, selesai">
          <Grid>
            <TextField label="Jam ACC pelanggan (WITA)" name="approvedAt" type="datetime-local" max={toLocalInput(new Date())} required />
            <TextField label="Jumlah revisi" name="revisions" type="number" min={0} defaultValue={0} required />
            <TextField label="Nama file siap cetak" name="fileName" defaultValue={job.files.at(-1)?.fileName} required className="sm:col-span-2" />
          </Grid>
        </ActionForm>
      );
    case "GUDANG":
      return <WarehouseWork job={job} user={user} />;
    case "DTF": {
      const running = job.prints.find((p) => !p.endedAt);
      const finished = job.prints.filter((p) => p.endedAt);
      return (
        <>
          <p className="text-sm">
            Tercetak {num(finished.reduce((s, p) => s + p.meterOk, 0), 2)} m OK dari kebutuhan {num(job.dtfMeters, 2)} m.
          </p>
          {finished.length > 0 && (
            <Table head={["Mesin", "OK", "Reject", "Penyebab", ""]}>
              {finished.map((p) => (
                <tr key={p.id}>
                  <td>{p.machine.name}</td>
                  <td>{num(p.meterOk, 2)} m</td>
                  <td>{num(p.meterReject, 2)} m</td>
                  <td>{p.rejectCause}</td>
                  <td>{p.operatorId === user.id && <VoidButton id={id} kind="DTF" recordId={p.id} />}</td>
                </tr>
              ))}
            </Table>
          )}
          {running ? (
            <ActionForm key={running.id} action={endJobPrintAction.bind(null, id, running.id)} submit="Simpan hasil cetak">
              <p className="text-sm">
                {running.machine.name} mulai {formatDateTime(running.startedAt)}
              </p>
              <PrintEndFields />
            </ActionForm>
          ) : (
            <ActionForm action={startJobPrintAction.bind(null, id)} submit="Mulai cetak" variant={finished.length ? "outline" : "primary"}>
              <PrintStartFields machines={machines} />
            </ActionForm>
          )}
          {!running && finished.length > 0 && <ActionForm action={finishPrintAction.bind(null, id)} submit="Selesai, film digunting dan dilabel" confirm="Semua film JO ini sudah selesai?" />}
        </>
      );
    }
    case "PRESS": {
      const running = job.presses.find((p) => !p.endedAt);
      const finished = job.presses.filter((p) => p.endedAt);
      return (
        <>
          <p className="text-sm">Sisa {Math.max(0, state.pressRemaining)} pcs yang harus dikerjakan.</p>
          {state.shirtsMissing > 0 && <p className="text-sm text-warning">Gudang masih harus mengeluarkan {state.shirtsMissing} kaos pengganti.</p>}
          {finished.length > 0 && (
            <Table head={["Operator", "OK", "Reject", "Penyebab", ""]}>
              {finished.map((p) => (
                <tr key={p.id}>
                  <td>{p.operator.name}</td>
                  <td>{p.pcsOk}</td>
                  <td>{p.pcsReject}</td>
                  <td>{p.rejectCause}</td>
                  <td>{p.operatorId === user.id && <VoidButton id={id} kind="PRESS" recordId={p.id} />}</td>
                </tr>
              ))}
            </Table>
          )}
          {running ? (
            <ActionForm key={running.id} action={endPressAction.bind(null, id, running.id)} submit="Simpan hasil">
              <p className="text-sm">
                {running.process}, {running.sides} sisi, mulai {formatDateTime(running.startedAt)}
              </p>
              <Grid className="sm:grid-cols-3">
                <TextField label="Pcs OK" name="pcsOk" type="number" min={0} max={state.pressRemaining} required />
                <TextField label="Pcs reject" name="pcsReject" type="number" min={0} defaultValue={0} required />
                <SelectField label="Penyebab reject" name="rejectCause" options={PRESS_REJECT_CAUSES} placeholder="Tidak ada reject" />
              </Grid>
            </ActionForm>
          ) : state.pressRemaining > 0 ? (
            <ActionForm action={startPressAction.bind(null, id)} submit="Mulai kerjakan">
              <Grid>
                <SelectField label="Shift" name="shift" options={SHIFTS} />
                <TextField label="Sisi per pcs" name="sides" type="number" min={1} max={6} defaultValue={job.printSides} required />
              </Grid>
            </ActionForm>
          ) : (
            <ActionForm action={finishPressAction.bind(null, id)} submit="Selesai, serahkan ke QC" />
          )}
        </>
      );
    }
    case "VENDOR":
      return (
        <ActionForm action={finishVendorAction.bind(null, id)} submit="Barang sudah kembali dari vendor">
          <TextField label="Nama vendor dan hasil hitung" name="note" required />
        </ActionForm>
      );
    case "QC": {
      const own = job.qcs.filter((q) => q.inspectorId === user.id && !q.deciderId);
      return (
        <>
          <p className="text-sm">
            {state.good} dari {state.pcs} pcs sudah lolos.
          </p>
          {own.length > 0 && (
            <Table head={["Diperiksa", "Defect", "Jenis", ""]}>
              {own.map((q) => (
                <tr key={q.id}>
                  <td>{q.inspected}</td>
                  <td>{q.defect}</td>
                  <td>{q.defectType}</td>
                  <td>
                    <VoidButton id={id} kind="QC" recordId={q.id} />
                  </td>
                </tr>
              ))}
            </Table>
          )}
          {!state.onHold && state.qcRemaining > 0 && (
            <ActionForm action={recordQcAction.bind(null, id)} submit="Simpan hasil periksa" clear>
              <Grid>
                <TextField label="Qty diperiksa" name="inspected" type="number" min={1} max={state.qcRemaining} required />
                <TextField label="Qty defect" name="defect" type="number" min={0} defaultValue={0} required />
                <SelectField label="Jenis defect" name="defectType" options={DEFECT_TYPES} placeholder="Tidak ada defect" />
                <SelectField label="Asal defect" name="defectFrom" options={DEFECT_SOURCES} placeholder="Tidak ada defect" />
                <TextField label="Catatan" name="notes" className="sm:col-span-2" />
              </Grid>
            </ActionForm>
          )}
          {!state.onHold && state.qcRemaining <= 0 && <ActionForm action={finishQcAction.bind(null, id)} submit="Selesai, sudah dikemas dan dilabel" />}
        </>
      );
    }
    case "SERAH":
      return (
        <Finish blocked={deliveryBlock({ ...job, outstanding })}>
          <ActionForm action={deliverJobAction.bind(null, id)} submit="Barang sudah diserahkan">
            <DeliveryFields delivery={job.delivery} cod={job.paymentMethod === "COD" ? Math.max(0, outstanding) : 0} />
          </ActionForm>
        </Finish>
      );
    case "TUTUP":
      return (
        <ActionForm action={closeJobAction.bind(null, id)} submit="Cocok, tutup JO">
          {job.documentType === "Faktur" ? (
            <p className="text-sm">Faktur Accurate: {job.number}</p>
          ) : (
            <TextField label="Nomor faktur Accurate" name="invoice" autoComplete="off" required className="sm:w-80" />
          )}
        </ActionForm>
      );
    default:
      return null;
  }
}

async function WarehouseWork({ job, user }: { job: Job; user: User }) {
  if (!can(user.role, "stok.catat")) return <Empty>Menunggu Gudang mengeluarkan kaos.</Empty>;
  const id = job.id;
  const state = production(job);
  const finishing = job.steps.some((s) => s.key === "GUDANG" && s.status === "DIKERJAKAN");
  const items = await prisma.stockItem.findMany({ where: { category: "Kaos polos", active: true }, orderBy: { name: "asc" } });
  const issued = job.stock.filter((m) => m.type === "KELUAR" && m.item);

  if (state.fromCustomer && state.deposited === 0) {
    return (
      <ActionForm action={depositShirtsAction.bind(null, id)} submit="Catat titipan">
        <Grid>
          <TextField label="Kaos titipan dihitung" name="quantity" type="number" min={1} hint={`JO: ${state.pcs} pcs`} required />
          <TextField label="Kondisi kaos" name="notes" required />
        </Grid>
      </ActionForm>
    );
  }
  return (
    <>
      <p className="text-sm">{state.shirtsMissing > 0 ? `Kurang ${state.shirtsMissing} pcs.` : "Jumlah kaos sudah cukup."}</p>
      <ul className="flex flex-col divide-y divide-border">
        {state.lines.map((line) => {
          const same = (a: string | null, b: string) => a?.trim().toLowerCase() === b.trim().toLowerCase();
          const matches = items.filter((i) => i.size === line.size && same(i.color, line.color) && i.sleeve === line.sleeve && i.sizeCategory === line.sizeCategory);
          const lack = state.fromCustomer ? 0 : Math.max(0, line.needed - line.issued);
          return (
            <li key={line.key} className="flex flex-col gap-2 py-3 text-sm">
              <p>
                <b className="font-medium">
                  {line.color} {line.size}
                </b>
                , {line.sleeve.toLowerCase()}, {line.sizeCategory.toLowerCase()}: butuh {line.needed}, keluar {line.issued}
              </p>
              {state.shirtsMissing > 0 &&
                (matches.length ? (
                  <ActionForm action={issueShirtsAction.bind(null, id)} submit="Keluarkan" variant="outline" className="sm:flex-row sm:items-end">
                    <input type="hidden" name="lineKey" value={line.key} />
                    <SelectField label="Barang" name="itemId" options={matches.map((m) => ({ value: m.id, label: `${m.code}, sisa ${num(m.quantity)}` }))} />
                    <TextField label="Jumlah" name="quantity" type="number" min={1} max={state.shirtsMissing} defaultValue={lack || ""} required className="sm:w-28" />
                  </ActionForm>
                ) : (
                  <p className="text-warning">Tidak ada barang terdaftar dengan warna, lengan, dan size ini. Minta Purchasing mendaftarkannya.</p>
                ))}
            </li>
          );
        })}
      </ul>
      {issued.length > 0 && (
        <More title="Kembalikan barang ke stok">
          <ActionForm action={returnShirtsAction.bind(null, id)} submit="Catat retur" variant="outline" clear>
            <p className="text-sm text-ink-soft">Hanya kaos yang masih layak jual.</p>
            <ReturnFields moves={issued.map((m) => ({ itemId: m.itemId!, lineKey: m.lineKey!, code: m.item!.code }))} />
          </ActionForm>
        </More>
      )}
      {finishing && state.linesComplete && state.shirtsMissing <= 0 && <ActionForm action={finishWarehouseAction.bind(null, id)} submit="Selesai, kaos diserahkan" />}
    </>
  );
}

function ReturnFields({ moves }: { moves: { itemId: string; lineKey: string; code: string }[] }) {
  const unique = [...new Map(moves.map((m) => [`${m.itemId}::${m.lineKey}`, m])).entries()];
  return (
    <Grid className="sm:grid-cols-3">
      <SelectField label="Barang" name="move" options={unique.map(([value, m]) => ({ value, label: `${m.code} (${m.lineKey.split("|").at(-1)})` }))} />
      <TextField label="Jumlah" name="quantity" type="number" min={1} required />
      <TextField label="Alasan" name="notes" required />
    </Grid>
  );
}

/** Reject QC diputus Leader, bukan operator (IK-PPIC-10). */
function Decisions({ job, user }: Props) {
  const held = job.qcs.filter((q) => q.action === "TAHAN");
  if (held.length === 0) return null;
  return (
    <div className="flex flex-col gap-4 border-t border-border pt-4">
      {held.map((q) => (
        <div key={q.id} className="flex flex-col gap-3 text-sm">
          <p className="text-danger">
            {q.defect} pcs ditahan: {q.defectType}, asal {q.defectFrom}
            {q.notes && `. ${q.notes}`}
          </p>
          {can(user.role, "jo.kendali") ? (
            <ActionForm action={decideDefectAction.bind(null, job.id, q.id)} submit="Simpan keputusan" confirm="Keputusan ini tidak bisa diubah. Lanjutkan?">
              <Grid>
                <SelectField label="Kategori" name="category" options={Object.entries(DEFECT_CATEGORIES).map(([value, label]) => ({ value, label }))} hint="K1 dan K2 diperbaiki, K3 diganti kaos baru" />
                <TextField label="Catatan" name="note" />
              </Grid>
              {job.method === "DTF" && <Check name="reprint">Film DTF perlu dicetak ulang</Check>}
            </ActionForm>
          ) : (
            <Empty>Menunggu keputusan Leader.</Empty>
          )}
        </div>
      ))}
    </div>
  );
}
