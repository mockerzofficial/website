import { Grid, rupiah, SelectField, TextField } from "@/components/erp/ui";
import { CASH_METHODS, CHANNELS, PRINT_REJECT_CAUSES, SHIFTS } from "@/lib/erp/options";

export const PaymentFields = ({ max }: { max: number }) => (
  <Grid>
    <TextField label="Jumlah (Rp)" name="amount" type="number" min={1} max={max} hint={`Sisa ${rupiah(max)}`} required />
    <SelectField label="Cara bayar" name="method" options={CASH_METHODS} />
    <TextField label="Nomor referensi" name="reference" hint="Wajib untuk transfer dan QRIS" />
  </Grid>
);

export const PrintStartFields = ({ machines }: { machines: { id: string; name: string; status: string }[] }) => (
  <Grid>
    <SelectField label="Shift" name="shift" options={SHIFTS} />
    <SelectField label="Mesin" name="machineId" options={machines.filter((m) => m.status === "SIAP").map((m) => ({ value: m.id, label: m.name }))} />
  </Grid>
);

export const PrintEndFields = () => (
  <Grid>
    <TextField label="Meter OK" name="meterOk" type="number" step="0.01" min={0} required />
    <TextField label="Meter reject" name="meterReject" type="number" step="0.01" min={0} defaultValue={0} required />
    <SelectField label="Penyebab reject" name="rejectCause" options={PRINT_REJECT_CAUSES} placeholder="Tidak ada reject" />
    <TextField label="Catatan" name="notes" />
  </Grid>
);

export const DeliveryFields = ({ delivery, cod }: { delivery: string; cod: number }) => (
  <Grid>
    <SelectField label="Cara serah" name="channel" options={CHANNELS[delivery as keyof typeof CHANNELS]} />
    <TextField label="Diterima oleh" name="receivedBy" required />
    {delivery === "Dikirim" && <TextField label="Nomor resi" name="trackingNo" hint="Wajib untuk ekspedisi" />}
    <TextField label="Kendala atau komplain" name="issue" />
    {cod > 0 && (
      <>
        <TextField label="Uang COD diterima (Rp)" name="cashAmount" type="number" min={0} hint={`Harus ${rupiah(cod)}`} required />
        <SelectField label="Cara bayar COD" name="cashMethod" options={CASH_METHODS} />
      </>
    )}
  </Grid>
);
