import "server-only";

/**
 * O vídeo abre no YouTube? Pergunta ao oEmbed (público e "não listado" respondem 200;
 * privado, apagado ou id inventado respondem 401/403/404/400).
 * "desconhecido" = YouTube fora do ar ou lento: não bloqueia ninguém por causa disso.
 * Resposta guardada por 1 h para a tela não consultar o YouTube a cada visita.
 */
export type StatusVideo = "ok" | "indisponivel" | "desconhecido";

export async function statusVideo(id: string | null, espera = 4000): Promise<StatusVideo> {
  if (!id) return "indisponivel";
  try {
    const r = await fetch(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
      { signal: AbortSignal.timeout(espera), next: { revalidate: 3600 } },
    );
    if (r.ok) return "ok";
    return [400, 401, 403, 404].includes(r.status) ? "indisponivel" : "desconhecido";
  } catch {
    return "desconhecido";
  }
}

/** Status de vários vídeos de uma vez, sem repetir consulta do mesmo id. */
export async function statusDosVideos(ids: (string | null)[]): Promise<Map<string, StatusVideo>> {
  const unicos = [...new Set(ids.filter((i): i is string => Boolean(i)))];
  const status = await Promise.all(unicos.map((id) => statusVideo(id)));
  return new Map(unicos.map((id, i) => [id, status[i]]));
}
