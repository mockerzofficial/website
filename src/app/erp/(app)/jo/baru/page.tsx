import type { Metadata } from "next";
import { PageHead } from "@/components/erp/ui";
import { requirePage } from "@/lib/erp/auth";
import { createJobAction } from "../../../actions";
import { OrderForm } from "../order-form";

export const metadata: Metadata = { title: "JO baru" };

export default async function NewJobPage() {
  const user = await requirePage("jo.buat");
  return (
    <>
      <PageHead title="JO baru" note="Boleh disimpan sebelum lengkap. JO baru bisa diserahkan ke Leader setelah semua data terisi dan DP masuk." />
      <OrderForm action={createJobAction} branch={user.branch} />
    </>
  );
}
