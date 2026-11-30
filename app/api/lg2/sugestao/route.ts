import { NextResponse } from "next/server";
import { createClient, usuarioDaRequisicao } from "@/lib/supabase/server";
import { redigirSugestao } from "@/lib/lg2-redacao";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const usuario = await usuarioDaRequisicao();
  if (!usuario) return NextResponse.json({ error: "Usuário não autenticado." }, { status: 401 });
  let corpo: unknown;
  try { corpo = await request.json(); } catch { return NextResponse.json({ error: "Corpo inválido." }, { status: 400 }); }
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  const { modulo, texto } = corpo as Record<string, unknown>;
  if (typeof modulo !== "number" || !Number.isInteger(modulo) || modulo < 1 || modulo > 10 || typeof texto !== "string" || !texto.trim() || texto.trim().length > 500) {
    return NextResponse.json({ error: "Sugestão inválida." }, { status: 400 });
  }
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("lg2_sugestao").insert({ user_id: usuario, modulo, texto: redigirSugestao(texto.trim()) });
    if (error?.code === "23505") return NextResponse.json({ error: "Você já enviou uma sugestão para este módulo hoje." }, { status: 429 });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Não foi possível enviar a sugestão." }, { status: 500 });
  }
}
