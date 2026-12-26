import { currentUser } from "@/lib/erp/auth";
import { ErpError } from "@/lib/erp/errors";
import { can } from "@/lib/erp/roles";
import { addDesign, checkUpload, MAX_DESIGN_BYTES, readDesign } from "@/lib/erp/service/design";

type Context = { params: Promise<{ id: string }> };
const reply = (status: number, error?: string) => Response.json({ error }, { status });

async function activeUser() {
  const user = await currentUser();
  return user && !user.mustChangePassword ? user : null;
}

/** id = file desain. `?asli` mengunduh file aslinya. */
export async function GET(request: Request, { params }: Context) {
  const user = await activeUser();
  if (!user) return reply(401);
  const original = new URL(request.url).searchParams.has("asli");
  const file = can(user.role, "jo.lihat") ? await readDesign(user, (await params).id, original) : null;
  if (!file) return reply(404);
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `${original ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
      "X-Content-Type-Options": "nosniff",
      // Isi sebuah id tidak pernah berubah; private supaya proxy tidak menyimpannya.
      "Cache-Control": "private, max-age=3600",
    },
  });
}

/** id = JO. Isi file dikirim mentah karena server action dibatasi 1 MB. */
export async function POST(request: Request, { params }: Context) {
  if (["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site") ?? "")) return reply(403, "Permintaan tidak valid.");
  const user = await activeUser();
  if (!user) return reply(401, "Sesi Anda sudah berakhir. Silakan masuk lagi.");
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  try {
    await checkUpload(user, id);
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = request.body?.getReader();
    for (let part = await reader?.read(); part?.value; part = await reader?.read()) {
      size += part.value.length;
      if (size > MAX_DESIGN_BYTES) {
        await reader?.cancel();
        return reply(413, "File lebih dari 50 MB.");
      }
      chunks.push(part.value);
    }
    await addDesign(user, id, { label: query.get("label"), fileName: query.get("nama") }, Buffer.concat(chunks));
    return reply(200);
  } catch (error) {
    if (error instanceof ErpError) return reply(400, error.message);
    console.error(error);
    return reply(500, "Terjadi kesalahan di sistem dan file belum tersimpan. Coba lagi.");
  }
}
