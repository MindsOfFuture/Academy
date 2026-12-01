import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { GestaoPapel } from "./types";

import { ehPermissao, type Permissao } from "./permissoes-catalogo";

export { PERMISSOES, LISTA_PERMISSOES, ehPermissao, type Permissao } from "./permissoes-catalogo";

/**
 * Permissões por pessoa, além do papel. O papel diz quem a pessoa é no projeto;
 * a permissão diz o que mais ela pode mexer. A coordenação tem todas; o banco
 * confere de novo em cada função (`public.gestao_pode`).
 */
export function pode(papel: GestaoPapel | null, minhas: readonly string[], permissao: Permissao): boolean {
  return papel === "coordenacao" || (papel === "bolsista" && minhas.includes(permissao));
}

/** Permissões da pessoa logada (uma vez por requisição). */
export const minhasPermissoes = cache(async (): Promise<Permissao[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("gestao_minhas_permissoes");
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown[]).filter(ehPermissao);
});

/** Coordenação: permissões de cada pessoa da equipe. */
export async function permissoesDaEquipe(): Promise<Map<string, Permissao[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("gestao_permissoes_equipe");
  if (error) throw new Error(error.message);
  const mapa = new Map<string, Permissao[]>();
  for (const l of (data ?? []) as { user_profile_id: string; permissao: string }[]) {
    if (ehPermissao(l.permissao)) mapa.set(l.user_profile_id, [...(mapa.get(l.user_profile_id) ?? []), l.permissao]);
  }
  return mapa;
}

export async function definirPermissao(pessoa: string, permissao: Permissao, dar: boolean): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("gestao_definir_permissao", { p_pessoa: pessoa, p_permissao: permissao, p_dar: dar });
  if (error) throw new Error(error.message);
}
