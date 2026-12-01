import { NextResponse } from "next/server";
import { usuarioDaRequisicao } from "@/lib/supabase/server";
import { videosDaTrilha } from "@/lib/api/gestao/lg2-videos";

/**
 * GET -> { videos: { "1": [{ id, titulo }], ... } }
 * Vídeos de cada etapa do Empreenda+, editados pela equipe em /gestao/videos.
 * A trilha (public/lg2/jornada/js/videos.js) busca esta lista ao abrir.
 */

export const dynamic = "force-dynamic";
const SEM_CACHE = { "Cache-Control": "no-store" };

export async function GET() {
  const usuario = await usuarioDaRequisicao();
  if (!usuario) return NextResponse.json({ error: "Usuário não autenticado." }, { status: 401, headers: SEM_CACHE });
  try {
    return NextResponse.json({ videos: await videosDaTrilha() }, { headers: SEM_CACHE });
  } catch {
    return NextResponse.json({ error: "Não foi possível carregar os vídeos." }, { status: 500, headers: SEM_CACHE });
  }
}
