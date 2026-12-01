import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface VideoEtapa {
  id: string; modulo: number; posicao: number; titulo: string; youtubeId: string;
  atualizadoEm: string; atualizadoPor: string;
}

/** Vídeos do Empreenda+ para a tela da equipe (as funções do banco conferem o papel). */
export async function listarVideosEtapas(): Promise<VideoEtapa[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lg2_videos_gestao");
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; modulo: number; posicao: number; titulo: string; youtube_id: string; atualizado_em: string; atualizado_por: string }[])
    .map((v) => ({ id: v.id, modulo: v.modulo, posicao: v.posicao, titulo: v.titulo, youtubeId: v.youtube_id, atualizadoEm: v.atualizado_em, atualizadoPor: v.atualizado_por }));
}

export async function salvarVideoEtapa(id: string | null, modulo: number, titulo: string, youtubeId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("lg2_video_salvar", { p_id: id, p_modulo: modulo, p_titulo: titulo, p_youtube_id: youtubeId });
  if (error) throw new Error(error.message);
}

export async function moverVideoEtapa(id: string, subir: boolean): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("lg2_video_mover", { p_id: id, p_subir: subir });
  if (error) throw new Error(error.message);
}

export async function removerVideoEtapa(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("lg2_video_remover", { p_id: id });
  if (error) throw new Error(error.message);
}

/** Lista que a trilha do Empreenda+ toca, agrupada por etapa: { 1: [{ id, titulo }], ... }. */
export async function videosDaTrilha(): Promise<Record<number, { id: string; titulo: string }[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lg2_videos");
  if (error) throw new Error(error.message);
  const porEtapa: Record<number, { id: string; titulo: string }[]> = {};
  for (const v of (data ?? []) as { modulo: number; titulo: string; youtube_id: string }[]) {
    (porEtapa[v.modulo] ??= []).push({ id: v.youtube_id, titulo: v.titulo });
  }
  return porEtapa;
}
