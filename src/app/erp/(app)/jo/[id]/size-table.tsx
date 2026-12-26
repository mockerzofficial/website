import { Table } from "@/components/erp/ui";
import { SIZES } from "@/lib/erp/options";
import { type Job } from "@/lib/erp/service/job";
import { itemPcs, totalPcs } from "@/lib/erp/totals";

export function SizeTable({ job }: { job: Job }) {
  if (job.items.length === 0) return <p className="text-sm text-ink-soft">Rincian kaos belum diisi.</p>;
  const sizes = SIZES.filter((s) => job.items.some((item) => item[s.field] > 0));
  return (
    <Table head={["Warna", "Lengan", "Kategori", ...sizes.map((s) => s.label), "Pcs"]}>
      {job.items.map((item) => (
        <tr key={item.id}>
          <td>{item.color}</td>
          <td>{item.sleeve}</td>
          <td>{item.sizeCategory}</td>
          {sizes.map((s) => (
            <td key={s.field}>{item[s.field] || ""}</td>
          ))}
          <td className="font-medium">{itemPcs(item)}</td>
        </tr>
      ))}
      <tr>
        <td colSpan={3 + sizes.length}>Total</td>
        <td className="font-medium">{totalPcs(job.items)}</td>
      </tr>
    </Table>
  );
}
