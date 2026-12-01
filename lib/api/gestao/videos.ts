import "server-only";
import { createClient } from "@/lib/supabase/server";
import { youtubeId } from "@/lib/youtube";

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

export async function salvarVideoEtapa(id: string | null, modulo: number, titulo: string, youtubeId: string, esperado?: string | null): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("lg2_video_salvar", { p_id: id, p_modulo: modulo, p_titulo: titulo, p_youtube_id: youtubeId, p_esperado: esperado ?? null });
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

export interface AulaVideo {
  id: string; curso: string; cursoStatus: string; modulo: string; moduloOrdem: number; ordem: number;
  titulo: string; link: string; youtubeId: string | null;
}

/** Aulas em vídeo de todos os cursos, com o link atual (youtubeId nulo = link quebrado). */
export async function listarAulasVideo(): Promise<AulaVideo[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("video_aulas");
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; curso: string; curso_status: string; modulo: string; modulo_ordem: number; ordem: number; titulo: string; link: string | null }[])
    .map((a) => ({ id: a.id, curso: a.curso, cursoStatus: a.curso_status, modulo: a.modulo, moduloOrdem: a.modulo_ordem, ordem: a.ordem,
      titulo: a.titulo, link: a.link ?? "", youtubeId: youtubeId(a.link ?? "") }));
}

export async function trocarVideoAula(aula: string, titulo: string, youtube: string, esperado?: string | null): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("video_trocar_aula", { p_aula: aula, p_titulo: titulo, p_youtube_id: youtube, p_esperado: esperado ?? null });
  if (error) throw new Error(error.message);
}

export interface AlteracaoVideo {
  id: string; tipo: "empreenda" | "aula" | "treinamento" | "marca"; local: string; acao: "incluiu" | "trocou" | "removeu" | "desfez";
  tituloAntes: string | null; linkAntes: string | null; tituloDepois: string | null; linkDepois: string | null;
  autor: string; em: string; podeDesfazer: boolean;
}

export async function historicoVideos(limite = 30): Promise<AlteracaoVideo[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("video_historico", { p_limite: limite });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; tipo: AlteracaoVideo["tipo"]; local: string; acao: AlteracaoVideo["acao"]; titulo_antes: string | null; link_antes: string | null; titulo_depois: string | null; link_depois: string | null; autor: string; em: string; pode_desfazer: boolean }[])
    .map((a) => ({ id: a.id, tipo: a.tipo, local: a.local, acao: a.acao, tituloAntes: a.titulo_antes, linkAntes: a.link_antes,
      tituloDepois: a.titulo_depois, linkDepois: a.link_depois, autor: a.autor, em: a.em, podeDesfazer: a.pode_desfazer }));
}

export async function desfazerAlteracao(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("video_desfazer", { p_alteracao: id });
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
