import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/erp/ui";
import { requirePage } from "@/lib/erp/auth";
import { findJob } from "@/lib/erp/service/job";
import { updateJobAction } from "../../../../actions";
import { OrderForm } from "../../order-form";

export const metadata: Metadata = { title: "Ubah data JO" };

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("jo.buat");
  const { id } = await params;
  const job = await findJob(user, id);
  const step = job?.steps.find((s) => s.key === "ORDER");
  if (!job || job.status !== "AKTIF" || step?.status !== "DIKERJAKAN" || step.ownerId !== user.id) notFound();
  return (
    <>
      <PageHead title={`Ubah data ${job.number}`} note={`SO ${job.soNumber}, cabang ${job.branch}`} />
      <OrderForm job={job} action={updateJobAction.bind(null, id)} />
    </>
  );
}
