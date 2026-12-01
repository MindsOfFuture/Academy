import { NextResponse } from "next/server";
import { usuarioDaRequisicao } from "@/lib/supabase/server";
import { videosDaTrilha } from "@/lib/api/gestao/videos";
import { statusDosVideos } from "@/lib/youtube-status";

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
    const porEtapa = await videosDaTrilha();
    // Vídeo que deixou de abrir no YouTube (apagado/privado) some da trilha até a equipe trocar;
    // se o YouTube não responder, mostra tudo (não esconde por dúvida).
    const status = await statusDosVideos(Object.values(porEtapa).flat().map((v) => v.id));
    const videos = Object.fromEntries(
      Object.entries(porEtapa)
        .map(([etapa, lista]) => [etapa, lista.filter((v) => status.get(v.id) !== "indisponivel")] as const)
        .filter(([, lista]) => lista.length > 0),
    );
    return NextResponse.json({ videos }, { headers: SEM_CACHE });
  } catch {
    return NextResponse.json({ error: "Não foi possível carregar os vídeos." }, { status: 500, headers: SEM_CACHE });
  }
}
