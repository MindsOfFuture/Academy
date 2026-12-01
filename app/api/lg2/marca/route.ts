import { NextResponse } from "next/server";
import { createClient, usuarioDaRequisicao } from "@/lib/supabase/server";

/** GET -> { logo: url | null }. Logo do Empreenda+ trocada pela gestão (/gestao/logos); nula = texto padrão. */
export const dynamic = "force-dynamic";
const SEM_CACHE = { "Cache-Control": "no-store" };

export async function GET() {
  if (!(await usuarioDaRequisicao())) return NextResponse.json({ error: "Usuário não autenticado." }, { status: 401, headers: SEM_CACHE });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("site_imagens");
  if (error) return NextResponse.json({ logo: null }, { headers: SEM_CACHE }); // sem logo, a trilha segue com o texto
  const logo = ((data ?? []) as { chave: string; url: string | null }[]).find((i) => i.chave === "empreenda_logo")?.url ?? null;
  return NextResponse.json({ logo }, { headers: SEM_CACHE });
}
