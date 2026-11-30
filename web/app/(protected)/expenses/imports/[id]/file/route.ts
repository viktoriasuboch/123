import { requireAdmin } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";
import { getExpImport } from "@/lib/data/expenses";
import { Uuid } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await requireAdmin();
  const { id } = await params;
  if (!Uuid.safeParse(id).success) return new Response("Bad id", { status: 400 });
  const imp = await getExpImport(id);
  if (!imp?.storage_path) return new Response("Not found", { status: 404 });
  const { data, error } = await createServerSupabase()
    .storage.from("statements")
    .download(imp.storage_path);
  if (error || !data) return new Response("Not found", { status: 404 });
  const name = encodeURIComponent(imp.file_name);
  return new Response(data, {
    headers: {
      "Content-Type": data.type || "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
    },
  });
}
