"use server";

import { revalidatePath } from "next/cache";
import { ensureGestaoMember } from "@/lib/api/gestao/auth";
import { moverVideoEtapa, removerVideoEtapa, salvarVideoEtapa } from "@/lib/api/gestao/lg2-videos";
import type { EstadoAcao } from "@/lib/api/gestao/types";
import { falha, mensagemDeErro, sucesso } from "@/lib/api/gestao/validacao";
import { youtubeId } from "@/lib/youtube";

/** Vídeos das etapas do Empreenda+. Qualquer membro ativo edita; o banco confere de novo. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function membro(): Promise<string | null> {
  try {
    await ensureGestaoMember();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Acesso negado.";
  }
}

function idDoForm(form: FormData): string | null {
  const id = String(form.get("id") ?? "");
  return UUID.test(id) ? id : null;
}

export async function salvarVideoAction(_anterior: EstadoAcao | null, form: FormData): Promise<EstadoAcao> {
  const negado = await membro();
  if (negado) return falha(negado);
  const id = form.get("id") ? idDoForm(form) : null;
  if (form.get("id") && !id) return falha("Vídeo não encontrado.");
  const modulo = Number(form.get("modulo"));
  const titulo = String(form.get("titulo") ?? "").trim();
  const codigo = youtubeId(String(form.get("link") ?? ""));
  if (!Number.isInteger(modulo) || modulo < 1 || modulo > 10) return falha("Escolha a etapa (1 a 10).");
  if (titulo.length < 3 || titulo.length > 120) return falha("Informe um título com 3 a 120 letras.");
  if (!codigo) return falha("Cole o link do vídeo no YouTube (por exemplo, https://youtube.com/shorts/...).");
  try {
    await salvarVideoEtapa(id, modulo, titulo, codigo);
  } catch (error) {
    return falha(mensagemDeErro(error));
  }
  revalidatePath("/gestao/videos");
  return sucesso(id ? "Vídeo trocado. Já aparece no Empreenda+." : `Vídeo incluído na Etapa ${modulo}. Já aparece no Empreenda+.`);
}

export async function moverVideoAction(_anterior: EstadoAcao | null, form: FormData): Promise<EstadoAcao> {
  const negado = await membro();
  if (negado) return falha(negado);
  const id = idDoForm(form);
  if (!id) return falha("Vídeo não encontrado.");
  try {
    await moverVideoEtapa(id, form.get("direcao") === "subir");
  } catch (error) {
    return falha(mensagemDeErro(error));
  }
  revalidatePath("/gestao/videos");
  return sucesso("Ordem atualizada.");
}

export async function removerVideoAction(_anterior: EstadoAcao | null, form: FormData): Promise<EstadoAcao> {
  const negado = await membro();
  if (negado) return falha(negado);
  const id = idDoForm(form);
  if (!id) return falha("Vídeo não encontrado.");
  try {
    await removerVideoEtapa(id);
  } catch (error) {
    return falha(mensagemDeErro(error));
  }
  revalidatePath("/gestao/videos");
  return sucesso("Vídeo removido do Empreenda+.");
}
